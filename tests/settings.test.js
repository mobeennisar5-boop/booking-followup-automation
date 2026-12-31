const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSettings } = require('../logic/settings.js');
const { settingRows } = require('./helpers.js');

test('accepts 9:00 and lower-case days', () => {
  const s = parseSettings(settingRows({ open_time: '9:00', open_days: 'mon, tue' }));
  assert.equal(s.open_time, '09:00');
  assert.deepEqual(s.open_days, ['Mon', 'Tue']);
});
test('accepts the way Google Sheets may show a time', () => {
  const s = parseSettings(settingRows({ open_time: '9:00:00 AM', close_time: '5:00 pm' }));
  assert.equal(s.open_time, '09:00');
  assert.equal(s.close_time, '17:00');
});
test('names the setting that is missing', () => {
  assert.throws(() => parseSettings(settingRows({ slot_minutes: '' })), /Setting slot_minutes is missing/);
});
test('names the setting that is wrong', () => {
  assert.throws(() => parseSettings(settingRows({ open_days: 'Mon, Funday' })), /Setting open_days/);
  assert.throws(() => parseSettings(settingRows({ close_time: 'late' })), /Setting close_time/);
  assert.throws(() => parseSettings(settingRows({ slot_minutes: 'half' })), /Setting slot_minutes/);
});
test('closed_dates can be empty', () => {
  assert.deepEqual(parseSettings(settingRows()).closed_dates, []);
});
