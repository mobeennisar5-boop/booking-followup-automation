// Booking page. Talks to two n8n webhooks: free-times and book.
// Google can be slow, and a booking needs several steps, so it gets more time.
const WAIT_MS = { 'free-times': 25000, book: 60000 };
const $ = (id) => document.getElementById(id);
const fields = ['customer_name', 'email', 'phone'];
const fieldForCode = { bad_name: 'customer_name', bad_email: 'email', not_allowed: 'email', too_many: 'email', bad_phone: 'phone' };
let asked = 0; // number of the newest free-times request, so a late old answer is ignored
let sending = false;
let shownDates = '';
let timesByDate = {}; // free times of every day, so changing the day needs no new request

async function ask(path, data) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS[path]);
  try {
    // A plain form post: the browser sends it without an extra "may I?" request.
    const answer = await fetch(`${window.BOOKING_CONFIG.n8n}/webhook/${path}`, {
      method: 'POST',
      body: new URLSearchParams(data),
      signal: stop.signal,
    });
    const body = await answer.json();
    if (typeof body.ok !== 'boolean') throw new Error('Not our answer');
    return body;
  } finally {
    clearTimeout(timer);
  }
}

const part = (date, options) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const longDay = (date) => `${part(date, { weekday: 'long' })}, ${Number(date.slice(8))} ${part(date, { month: 'long' })}`;
function clock(time) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

const picked = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value || '';

function option(name, value, text, spoken, place) {
  const label = document.createElement('label');
  label.className = 'option arrive';
  label.style.setProperty('--i', place);
  const input = document.createElement('input');
  Object.assign(input, { type: 'radio', name, value });
  input.setAttribute('aria-label', spoken);
  const face = document.createElement('span');
  face.textContent = text;
  label.append(input, face);
  return label;
}

const blanks = (count) => Array.from({ length: count }, () => Object.assign(document.createElement('span'), { className: 'blank' }));

// Writes a value on the card, with a short "being written" move when it is new.
function write(id, text) {
  const line = $(id);
  if (line.textContent === text) return;
  line.textContent = text;
  line.classList.remove('write');
  void line.offsetWidth; // lets the same animation start again
  if (text && id !== 'card-name') line.classList.add('write');
}

function fillCard() {
  const date = picked('date');
  const time = picked('start_time');
  write('card-day', date ? longDay(date) : '');
  write('card-time', time ? clock(time) : '');
  write('card-name', $('customer_name').value.trim());
}

// Full weeks from Monday to Sunday. Days that cannot be booked are plain numbers.
function showDays(dates) {
  const DAY = 86400000;
  const first = Date.parse(`${dates[0]}T00:00:00Z`);
  const last = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`);
  const weekday = (moment) => (new Date(moment).getUTCDay() + 6) % 7; // Monday is 0
  const cells = [];
  for (let moment = first - weekday(first) * DAY; moment <= last + (6 - weekday(last)) * DAY; moment += DAY) {
    const date = new Date(moment).toISOString().slice(0, 10);
    const number = String(Number(date.slice(8)));
    if (dates.includes(date)) cells.push(option('date', date, number, longDay(date), cells.length));
    else {
      const cell = Object.assign(document.createElement('span'), { className: 'off', textContent: number });
      cell.setAttribute('aria-hidden', 'true');
      cells.push(cell);
    }
  }
  $('days').replaceChildren(...cells);
}

function showTimes(times) {
  $('times').replaceChildren(...times.map((time, place) => option('start_time', time, clock(time), clock(time), place)));
  $('times-hint').textContent = times.length ? `${times.length} free` : 'No free time. Please pick another day.';
  fillCard();
}

function offline(isOffline) {
  $('offline').hidden = !isOffline;
  $('form').hidden = isOffline;
}

async function load(date) {
  asked += 1;
  const mine = asked;
  $('times').replaceChildren(...blanks(16));
  if (!shownDates) $('days').replaceChildren(...blanks(21));
  $('times-hint').textContent = 'Loading free times…';
  fillCard();
  try {
    const answer = await ask('free-times', { date });
    if (mine !== asked) return;
    if (!answer.ok) throw new Error(answer.message);
    timesByDate = answer.data.times_by_date || {};
    const { dates, times, business_name, service_name, slot_minutes } = answer.data;
    $('card-title').textContent = `${service_name} at ${business_name}`;
    $('lead').textContent = `${service_name}, ${slot_minutes} minutes. You get an email as soon as it is booked.`;
    // Redraw the days only when they changed, so the keyboard stays where it was.
    if (shownDates !== dates.join()) {
      shownDates = dates.join();
      showDays(dates);
    }
    document.querySelectorAll('input[name="date"]').forEach((input) => { input.checked = input.value === answer.data.date; });
    offline(false);
    showTimes(times);
  } catch {
    if (mine === asked) offline(true);
  }
}

function setWrong(field, text) {
  $(field).setAttribute('aria-invalid', String(Boolean(text)));
  $(`${field}-wrong`).textContent = text;
  $(`${field}-wrong`).hidden = !text;
}

function check() {
  const digits = $('phone').value.replace(/\D/g, '');
  const wrong = {
    customer_name: $('customer_name').value.trim() ? '' : 'Please write your name.',
    email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test($('email').value.trim()) ? '' : 'Please write a full email, like name@example.com.',
    phone: digits.length >= 7 && digits.length <= 15 ? '' : 'Please write a phone number with 7 to 15 digits.',
  };
  fields.forEach((field) => setWrong(field, wrong[field]));
  if (!picked('date') || !picked('start_time')) {
    $('message').textContent = 'Please pick a day and a time.';
    (document.querySelector('input[name="start_time"]') || document.querySelector('input[name="date"]'))?.focus();
    return false;
  }
  const first = fields.find((field) => wrong[field]);
  if (first) $(first).focus();
  return !first;
}

function booked(isBooked) {
  $('stamp').hidden = !isBooked;
  $('book').hidden = isBooked;
  $('again').hidden = !isBooked;
  $('card').classList.toggle('hit', isBooked);
  document.querySelectorAll('fieldset').forEach((set) => { set.disabled = isBooked; });
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending) return;
  $('message').textContent = '';
  if (!check()) return;
  sending = true;
  $('book').disabled = true;
  $('book').textContent = 'Booking, please wait…';
  const date = picked('date');
  try {
    const answer = await ask('book', {
      date,
      start_time: picked('start_time'),
      ...Object.fromEntries(fields.map((field) => [field, $(field).value.trim()])),
    });
    if (answer.ok) {
      booked(true);
      $('message').textContent = `We sent an email to ${$('email').value.trim()}.`;
      $('stamp').focus();
    } else if (fieldForCode[answer.code]) {
      setWrong(fieldForCode[answer.code], answer.message);
      $(fieldForCode[answer.code]).focus();
    } else {
      $('message').textContent = answer.message;
      if (answer.code === 'taken' || answer.code === 'bad_time') load(date);
    }
  } catch {
    // The booking may still have been saved, so do not invite a blind second try.
    $('message').textContent = 'We did not get an answer. Please check your email before you try again.';
  } finally {
    sending = false;
    $('book').disabled = false;
    $('book').textContent = 'Book appointment';
  }
});

$('days').addEventListener('change', () => {
  $('message').textContent = '';
  const date = picked('date');
  if (timesByDate[date]) {
    asked += 1; // an older request must not overwrite this choice
    showTimes(timesByDate[date]);
  } else load(date);
});
$('times').addEventListener('change', () => { $('message').textContent = ''; fillCard(); });
$('customer_name').addEventListener('input', fillCard);
fields.forEach((field) => $(field).addEventListener('input', () => setWrong(field, '')));
$('retry').addEventListener('click', () => { offline(false); load(''); });
$('again').addEventListener('click', () => { booked(false); $('message').textContent = ''; load(picked('date')); });

$('form').hidden = false;
load('');
