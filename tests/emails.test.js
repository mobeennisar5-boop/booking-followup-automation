const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSettings } = require('../logic/settings.js');
const { buildEmail, formatWhen } = require('../logic/emails.js');
const { settingRows, booking } = require('./helpers.js');
const settings = parseSettings(settingRows());
const links = { site: 'https://example.com/app' };

test('writes the date the way people say it', () => {
  assert.equal(formatWhen('2027-01-12', '10:30'), 'Tuesday, 12 January at 10:30 AM');
  assert.equal(formatWhen('2027-01-12', '12:00'), 'Tuesday, 12 January at 12:00 PM');
});
test('first email goes to the customer with a private link', () => {
  const e = buildEmail('booking_received', settings, booking(), null, links);
  assert.equal(e.to, 'other@example.com');
  assert.match(e.subject, /Demo Business/);
  assert.match(e.html, /https:\/\/example\.com\/app\/customer\.html#t=TOKEN/);
  assert.match(e.html, /Monday, 11 January at 10:00 AM/);
});
test('code in a name is shown as text', () => {
  const e = buildEmail('booking_received', settings, booking({ customer_name: '<b>Ali</b>' }), null, links);
  assert.match(e.html, /&lt;b&gt;Ali&lt;\/b&gt;/);
  assert.ok(!e.html.includes('<b>Ali</b>'));
});
