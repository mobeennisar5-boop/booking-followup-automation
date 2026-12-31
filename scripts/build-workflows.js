// Makes the n8n workflow files from the tested code in logic/.
//   node scripts/build-workflows.js             -> workflows/   (safe to share, no Sheet ID)
//   SHEET_ID=... node scripts/build-workflows.js -> import-me/  (for your own n8n, ignored by git)
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://mobeennisar5-boop.github.io/booking-followup-automation';
const PAGE_ORIGIN = new URL(SITE).origin;
const TIMEZONE = 'Asia/Karachi';

const logic = (...names) => names.map((n) => fs.readFileSync(path.join(ROOT, 'logic', `${n}.js`), 'utf8').trim()).join('\n\n');

function buildAll(sheetId) {
  const google = {
    sheets: { googleSheetsOAuth2Api: { id: null, name: 'Google Sheets account' } },
    gmail: { gmailOAuth2: { id: null, name: 'Gmail account' } },
    calendar: { googleCalendarOAuth2Api: { id: null, name: 'Google Calendar account' } },
  };
  const tab = (name) => ({
    documentId: { __rl: true, mode: 'id', value: sheetId },
    sheetName: { __rl: true, mode: 'name', value: name },
  });
  const node = (name, type, typeVersion, position, parameters, extra = {}) => ({
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters, ...extra,
  });
  const webhook = (name, urlPath, position) => node(name, 'webhook', 2, position, {
    httpMethod: 'POST', path: urlPath, responseMode: 'responseNode', options: { allowedOrigins: PAGE_ORIGIN },
  }, { webhookId: `booking-followup-${urlPath}` });
  const readTab = (name, tabName, position) => node(name, 'googleSheets', 4.7, position, {
    operation: 'read', ...tab(tabName), options: {},
  }, { credentials: google.sheets, executeOnce: true, alwaysOutputData: true });
  const saveCells = (name, tabName, key, values, position) => node(name, 'googleSheets', 4.7, position, {
    operation: 'update', ...tab(tabName),
    columns: {
      mappingMode: 'defineBelow', value: values, matchingColumns: [key],
      schema: Object.keys(values).map((id) => ({ id, displayName: id, required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true })),
      attemptToConvertTypes: false, convertFieldsToString: false,
    },
    options: { cellFormat: 'RAW' },
  }, { credentials: google.sheets });
  const code = (name, position, jsCode) => node(name, 'code', 2, position, { jsCode });
  const yesNo = (name, position, expression) => node(name, 'if', 2.2, position, {
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{ id: `${name}-1`, leftValue: expression, rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }],
      combinator: 'and',
    },
    options: {},
  });
  const answer = (name, position, body) => node(name, 'respondToWebhook', 1.1, position, { respondWith: 'json', responseBody: body, options: {} });
  const note = (content, position, width, height) => node(`Note ${position.join(' ')}`, 'stickyNote', 1, position, { content, width, height });
  const workflow = (name, nodes, links) => {
    const connections = {};
    for (const [from, to, output = 0] of links) {
      connections[from] ??= { main: [] };
      while (connections[from].main.length <= output) connections[from].main.push([]);
      connections[from].main[output].push({ node: to, type: 'main', index: 0 });
    }
    return { name, nodes, connections, settings: { executionOrder: 'v1', timezone: TIMEZONE }, pinData: {} };
  };

  const START = `const settings = parseSettings($('Read Settings').all().map((i) => i.json));
const bookings = $('Read Bookings').all().map((i) => i.json).filter((b) => b.booking_id);
const now = $now.setZone(settings.timezone).toFormat('yyyy-MM-dd HH:mm');`;

  const freeTimesFlow = workflow('01 Free times', [
    note('## 01 Free times\nThe booking page asks which times are free.\nNothing is saved or changed here.', [-60, 20], 420, 130),
    webhook('Page asks for times', 'free-times', [0, 200]),
    readTab('Read Settings', 'Settings', [220, 200]),
    readTab('Read Bookings', 'Bookings', [440, 200]),
    code('Find free times', [660, 200], `${logic('settings', 'bookings')}

// ---- This workflow ----
${START}
const asked = String($('Page asks for times').first().json.body?.date || '');
const dates = bookingDates(settings, now);
const date = asked || dates.find((d) => freeTimes(settings, bookings, d, now).length) || dates[0] || '';
return [{ json: { ok: true, code: 'ok', message: '', data: {
  business_name: settings.business_name, service_name: settings.service_name, slot_minutes: settings.slot_minutes,
  dates, date, times: freeTimes(settings, bookings, date, now),
  times_by_date: Object.fromEntries(dates.map((d) => [d, freeTimes(settings, bookings, d, now)])),
} } }];`),
    answer('Send times to page', [880, 200], '={{ JSON.stringify($json) }}'),
  ], [
    ['Page asks for times', 'Read Settings'], ['Read Settings', 'Read Bookings'], ['Read Bookings', 'Find free times'], ['Find free times', 'Send times to page'],
  ]);

  const id = "={{ $('Make the row').first().json.booking_id }}";
  const timeNow = "={{ $now.setZone($('Check the request').first().json.timezone).toFormat('yyyy-MM-dd HH:mm') }}";
  const bookingFlow = workflow('02 Booking', [
    note('## 02 Booking\nSaves the booking first, then reads the Sheet again. The first row for a time wins, so two people can never hold the same time.', [-60, -40], 620, 140),
    webhook('Customer presses Book', 'book', [0, 200]),
    readTab('Read Settings', 'Settings', [220, 200]),
    readTab('Read Bookings', 'Bookings', [440, 200]),
    code('Check the request', [660, 200], `${logic('settings', 'bookings')}

// ---- This workflow ----
${START}
const result = validateBooking($('Customer presses Book').first().json.body, settings, bookings, now);
return [{ json: { ...result, now, timezone: settings.timezone } }];`),
    yesNo('Request is fine?', [880, 200], '={{ $json.ok }}'),
    answer('Say what is wrong', [1100, 380], '={{ JSON.stringify({ ok: false, code: $json.code, message: $json.message, data: {} }) }}'),
    node('Make random codes', 'crypto', 1, [1100, 100], { action: 'generate', dataPropertyName: 'random', encodingType: 'hex', stringLength: 60 }),
    code('Make the row', [1320, 100], `const { random, clean, now } = $input.first().json;
return [{ json: {
  booking_id: 'B-' + random.slice(48), created_at: now,
  customer_name: clean.customer_name, email: clean.email, phone: clean.phone, date: clean.date, start_time: clean.start_time,
  status: 'checking', attendance: '', attendance_at: '', customer_token: random.slice(0, 48),
  calendar_event_id: '', confirmation_sent: '', reminder_sent: '', book_again_sent: '',
} }];`),
    node('Save the row', 'googleSheets', 4.7, [1540, 100], {
      operation: 'append', ...tab('Bookings'),
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: [], attemptToConvertTypes: false, convertFieldsToString: false },
      options: { cellFormat: 'RAW', useAppend: true, handlingExtraData: 'error' },
    }, { credentials: google.sheets }),
    readTab('Read Bookings again', 'Bookings', [1760, 100]),
    code('Who was first?', [1980, 100], `${logic('settings', 'bookings')}

// ---- This workflow ----
const booking = $('Make the row').first().json;
const result = pickWinner($input.all().map((i) => i.json).filter((b) => b.booking_id), booking.booking_id);
const answers = {
  lost: ['taken', 'Someone just took this time. Please pick another one.'],
  missing: ['try_again', 'Your booking was not saved. Please try again.'],
};
const [code, message] = answers[result] || ['ok', 'Booked. Please check your email.'];
return [{ json: { won: result === 'won', code, message, booking } }];`),
    yesNo('Did this one win?', [2200, 100], '={{ $json.won }}'),
    answer('Say time was taken', [2420, 300], '={{ JSON.stringify({ ok: false, code: $json.code, message: $json.message, data: {} }) }}'),
    saveCells('Mark as rejected', 'Bookings', 'booking_id', { booking_id: id, status: 'rejected' }, [2640, 300]),
    saveCells('Mark as booked', 'Bookings', 'booking_id', { booking_id: id, status: 'booked' }, [2420, 0]),
    answer('Say it is booked', [2640, 0], `={{ JSON.stringify({ ok: true, code: 'ok', message: $('Who was first?').first().json.message, data: { date: $('Make the row').first().json.date, start_time: $('Make the row').first().json.start_time } }) }}`),
    code('Write the email', [2860, -100], `${logic('settings', 'emails')}

// ---- This workflow ----
const settings = parseSettings($('Read Settings').all().map((i) => i.json));
const booking = $('Make the row').first().json;
const email = buildEmail('booking_received', settings, booking, null, { site: '${SITE}' });
return [{ json: { ...email, from_name: settings.business_name } }];`),
    saveCells('Mark email as sending', 'Bookings', 'booking_id', { booking_id: id, confirmation_sent: 'sending' }, [3080, -100]),
    node('Send the email', 'gmail', 2.1, [3300, -100], {
      sendTo: "={{ $('Write the email').first().json.to }}", subject: "={{ $('Write the email').first().json.subject }}",
      emailType: 'html', message: "={{ $('Write the email').first().json.html }}",
      options: { appendAttribution: false, senderName: "={{ $('Write the email').first().json.from_name }}" },
    }, { credentials: google.gmail, webhookId: 'booking-followup-mail-02' }),
    saveCells('Save the sent time', 'Bookings', 'booking_id', { booking_id: id, confirmation_sent: timeNow }, [3520, -100]),
    code('Write the Calendar event', [2860, 120], `${logic('settings')}

// ---- This workflow ----
const settings = parseSettings($('Read Settings').all().map((i) => i.json));
const b = $('Make the row').first().json;
const start = DateTime.fromFormat(b.date + ' ' + b.start_time, 'yyyy-MM-dd HH:mm', { zone: settings.timezone });
return [{ json: {
  start: start.toISO(), end: start.plus({ minutes: settings.slot_minutes }).toISO(),
  title: settings.service_name + ': ' + b.customer_name, details: 'Phone: ' + b.phone + '\\nBooking: ' + b.booking_id,
} }];`),
    node('Add to Calendar', 'googleCalendar', 1.3, [3080, 120], {
      calendar: { __rl: true, mode: 'list', value: 'primary', cachedResultName: 'Main calendar' },
      start: '={{ $json.start }}', end: '={{ $json.end }}',
      additionalFields: { summary: '={{ $json.title }}', description: '={{ $json.details }}' },
    }, { credentials: google.calendar }),
    saveCells('Save the Calendar ID', 'Bookings', 'booking_id', { booking_id: id, calendar_event_id: '={{ $json.id }}' }, [3300, 120]),
  ], [
    ['Customer presses Book', 'Read Settings'], ['Read Settings', 'Read Bookings'], ['Read Bookings', 'Check the request'],
    ['Check the request', 'Request is fine?'], ['Request is fine?', 'Make random codes', 0], ['Request is fine?', 'Say what is wrong', 1],
    ['Make random codes', 'Make the row'], ['Make the row', 'Save the row'], ['Save the row', 'Read Bookings again'],
    ['Read Bookings again', 'Who was first?'], ['Who was first?', 'Did this one win?'],
    ['Did this one win?', 'Mark as booked', 0], ['Did this one win?', 'Say time was taken', 1], ['Say time was taken', 'Mark as rejected'],
    ['Mark as booked', 'Say it is booked'], ['Say it is booked', 'Write the email'], ['Say it is booked', 'Write the Calendar event'],
    ['Write the email', 'Mark email as sending'], ['Mark email as sending', 'Send the email'], ['Send the email', 'Save the sent time'],
    ['Write the Calendar event', 'Add to Calendar'], ['Add to Calendar', 'Save the Calendar ID'],
  ]);

  return { '01-free-times.json': freeTimesFlow, '02-booking.json': bookingFlow };
}

module.exports = { buildAll };

if (require.main === module) {
  const sheetId = process.env.SHEET_ID;
  const folder = path.join(ROOT, sheetId ? 'import-me' : 'workflows');
  fs.mkdirSync(folder, { recursive: true });
  for (const [file, content] of Object.entries(buildAll(sheetId || 'PUT-YOUR-SHEET-ID-HERE'))) {
    fs.writeFileSync(path.join(folder, file), JSON.stringify(content, null, 2) + '\n');
    console.log('wrote', path.relative(ROOT, path.join(folder, file)));
  }
}
