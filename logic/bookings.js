// Free times, booking checks and the "who was first" check.
// All dates and times are local to the business, written like 2027-01-11 10:30.
if (typeof require === 'function' && typeof DAY_NAMES === 'undefined') {
  globalThis.DAY_NAMES = require('./settings.js').DAY_NAMES;
}
const HOLDS_A_TIME = ['checking', 'booked', 'confirmed'];

function toMinutes(local) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/.exec(String(local || ''));
  if (!m) return null;
  const date = new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4] || 0, m[5] || 0));
  if (date.getUTCMonth() !== m[2] - 1 || date.getUTCDate() !== Number(m[3])) return null;
  return date.getTime() / 60000;
}

function clock(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

function isOpenDate(settings, date, now) {
  const day = toMinutes(date);
  if (day === null) return false;
  const daysAhead = (day - toMinutes(String(now).slice(0, 10))) / 1440;
  return daysAhead >= 0 && daysAhead <= settings.max_days_ahead
    && settings.open_days.includes(DAY_NAMES[new Date(day * 60000).getUTCDay()])
    && !settings.closed_dates.includes(date);
}

function bookingDates(settings, now) {
  const today = toMinutes(String(now).slice(0, 10));
  const dates = [];
  for (let i = 0; i <= settings.max_days_ahead; i++) {
    const date = new Date((today + i * 1440) * 60000).toISOString().slice(0, 10);
    if (isOpenDate(settings, date, now)) dates.push(date);
  }
  return dates;
}

// Two times clash when they are closer together than one appointment.
function clashes(settings, booking, date, time) {
  return HOLDS_A_TIME.includes(booking.status) && booking.date === date
    && Math.abs(toMinutes(`${date} ${booking.start_time}`) - toMinutes(`${date} ${time}`)) < settings.slot_minutes;
}

function possibleTimes(settings, date, now) {
  if (!isOpenDate(settings, date, now)) return [];
  const [open, close] = [settings.open_time, settings.close_time].map((t) => toMinutes(`2000-01-01 ${t}`) - toMinutes('2000-01-01'));
  const earliest = toMinutes(now) + settings.min_notice_hours * 60;
  const times = [];
  for (let t = open; t + settings.slot_minutes <= close; t += settings.slot_minutes) {
    if (toMinutes(date) + t >= earliest) times.push(clock(t));
  }
  return times;
}

function freeTimes(settings, bookings, date, now) {
  return possibleTimes(settings, date, now).filter((time) => !bookings.some((b) => clashes(settings, b, date, time)));
}

function isAllowedEmail(settings, email) {
  if (!settings.demo_mode) return true;
  const plain = email.replace(/\+[^@]*@/, '@');
  return settings.allowed_emails.includes(email) || settings.allowed_emails.includes(plain);
}

function validateBooking(input, settings, bookings, now) {
  const text = (name) => String((input && input[name]) ?? '').trim();
  const clean = {
    customer_name: text('customer_name'), email: text('email').toLowerCase(), phone: text('phone'),
    date: text('date'), start_time: text('start_time'),
  };
  const no = (code, message) => ({ ok: false, code, message });
  const digits = clean.phone.replace(/[\s()+-]/g, '');

  if (!clean.customer_name || clean.customer_name.length > 80) return no('bad_name', 'Please write your name.');
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(clean.email) || clean.email.length > 120) return no('bad_email', 'Please check your email address.');
  if (!/^\d{7,15}$/.test(digits)) return no('bad_phone', 'Please check your phone number.');
  if (!isAllowedEmail(settings, clean.email)) return no('not_allowed', 'This is a demo, so only test emails can book.');

  const clash = bookings.find((b) => clashes(settings, b, clean.date, clean.start_time));
  if (clash && String(clash.email).toLowerCase() === clean.email) return no('already_yours', 'You already have this time.');
  if (clash) return no('taken', 'Someone just took this time. Please pick another one.');
  if (!possibleTimes(settings, clean.date, now).includes(clean.start_time)) return no('bad_time', 'This time is not available. Please pick another one.');

  const future = bookings.filter((b) => HOLDS_A_TIME.includes(b.status)
    && String(b.email).toLowerCase() === clean.email && toMinutes(`${b.date} ${b.start_time}`) > toMinutes(now));
  if (future.length >= 3) return no('too_many', 'You already have three bookings. Please cancel one first.');

  return { ok: true, code: 'ok', message: '', clean: { ...clean, phone: digits } };
}

// Run after the row is saved. The first row in the Sheet for a time wins it.
function pickWinner(bookings, bookingId) {
  const mine = bookings.find((b) => b.booking_id === bookingId);
  if (!mine) return 'missing';
  const first = bookings.find((b) => HOLDS_A_TIME.includes(b.status) && b.date === mine.date && b.start_time === mine.start_time);
  return first === mine ? 'won' : 'lost';
}

if (typeof module !== 'undefined') module.exports = { freeTimes, bookingDates, validateBooking, pickWinner, toMinutes };
