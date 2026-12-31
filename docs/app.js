// Booking page. Talks to two n8n webhooks: free-times and book.
// Google can be slow, and a booking needs several steps, so it gets more time.
const WAIT_MS = { 'free-times': 25000, book: 60000 };
const $ = (id) => document.getElementById(id);
const fields = ['customer_name', 'email', 'phone'];
const fieldForCode = { bad_name: 'customer_name', bad_email: 'email', not_allowed: 'email', too_many: 'email', bad_phone: 'phone' };
let asked = 0; // number of the newest free-times request, so a late old answer is ignored
let sending = false;
let shownDates = '';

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

function option(name, value, lines, checked) {
  const label = document.createElement('label');
  label.className = 'option';
  const input = document.createElement('input');
  Object.assign(input, { type: 'radio', name, value, checked });
  const face = document.createElement('span');
  lines.forEach(([tag, text]) => {
    const line = document.createElement(tag);
    line.textContent = text;
    line.style.display = tag === 'i' ? 'block' : '';
    line.style.fontStyle = 'normal';
    face.append(line);
  });
  label.append(input, face);
  return label;
}

function fillCard() {
  const date = picked('date');
  const time = picked('start_time');
  $('card-day').textContent = date ? longDay(date) : '';
  $('card-time').textContent = time ? clock(time) : '';
  $('card-name').textContent = $('customer_name').value.trim();
}

function showTimes(times) {
  $('times').replaceChildren(...times.map((time) => option('start_time', time, [['i', clock(time)]], false)));
  $('times-hint').hidden = times.length > 0;
  $('times-hint').textContent = times.length ? '' : 'No free time on this day. Please pick another day.';
  fillCard();
}

function offline(isOffline) {
  $('offline').hidden = !isOffline;
  $('form').hidden = isOffline;
}

async function load(date) {
  asked += 1;
  const mine = asked;
  $('times').replaceChildren();
  $('times-hint').hidden = false;
  $('times-hint').textContent = 'Loading free times…';
  fillCard();
  try {
    const answer = await ask('free-times', { date });
    if (mine !== asked) return;
    if (!answer.ok) throw new Error(answer.message);
    const { dates, times, business_name, service_name, slot_minutes } = answer.data;
    $('card-title').textContent = `${service_name} at ${business_name}`;
    $('lead').textContent = `${service_name}, ${slot_minutes} minutes. You get an email as soon as it is booked.`;
    // Redraw the days only when they changed, so the keyboard stays where it was.
    if (shownDates !== dates.join()) {
      shownDates = dates.join();
      $('days').replaceChildren(...dates.map((day) => option('date', day, [
        ['i', part(day, { weekday: 'short' })], ['b', String(Number(day.slice(8)))], ['i', part(day, { month: 'short' })],
      ], false)));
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

$('days').addEventListener('change', () => { $('message').textContent = ''; load(picked('date')); });
$('times').addEventListener('change', () => { $('message').textContent = ''; fillCard(); });
$('customer_name').addEventListener('input', fillCard);
fields.forEach((field) => $(field).addEventListener('input', () => setWrong(field, '')));
$('retry').addEventListener('click', () => { offline(false); load(''); });
$('again').addEventListener('click', () => { booked(false); $('message').textContent = ''; load(picked('date')); });

$('form').hidden = false;
load('');
