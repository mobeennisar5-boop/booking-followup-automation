// Reads the Settings tab and checks every value.
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TEXT_SETTINGS = ['business_name', 'service_name', 'timezone', 'staff_email', 'manager_email', 'owner_email',
  'demo_mode', 'confirm_text', 'reminder_text', 'book_again_text'];
const NUMBER_SETTINGS = ['slot_minutes', 'min_notice_hours', 'max_days_ahead', 'staff_reminder_hours', 'manager_alert_hours'];

function splitList(text) {
  return String(text || '').split(',').map((part) => part.trim()).filter(Boolean);
}

function readTime(text) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i.exec(String(text).trim());
  if (!m) return null;
  let hour = Number(m[1]);
  if (m[3]) hour = (hour % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  if (hour > 23 || Number(m[2]) > 59) return null;
  return String(hour).padStart(2, '0') + ':' + m[2];
}

function parseSettings(rows) {
  const raw = {};
  for (const row of rows) {
    if (row && row.setting) raw[String(row.setting).trim()] = String(row.value ?? '').trim();
  }
  const need = (name) => {
    if (!raw[name]) throw new Error(`Setting ${name} is missing`);
    return raw[name];
  };
  const settings = {};
  for (const name of TEXT_SETTINGS) settings[name] = need(name);
  for (const name of NUMBER_SETTINGS) {
    const value = Number(need(name));
    if (!Number.isFinite(value) || value < 0 || (name === 'slot_minutes' && value < 5)) {
      throw new Error(`Setting ${name} is not a correct number`);
    }
    settings[name] = value;
  }
  for (const name of ['open_time', 'close_time']) {
    settings[name] = readTime(need(name));
    if (!settings[name]) throw new Error(`Setting ${name} is not a time like 09:00`);
  }
  settings.open_days = splitList(need('open_days')).map((day) => {
    const name = day.slice(0, 1).toUpperCase() + day.slice(1, 3).toLowerCase();
    if (!DAY_NAMES.includes(name)) throw new Error(`Setting open_days has an unknown day: ${day}`);
    return name;
  });
  settings.demo_mode = settings.demo_mode.toLowerCase() !== 'no';
  settings.closed_dates = splitList(raw.closed_dates);
  settings.allowed_emails = splitList(raw.allowed_emails).map((email) => email.toLowerCase());
  return settings;
}

if (typeof module !== 'undefined') module.exports = { DAY_NAMES, parseSettings };
