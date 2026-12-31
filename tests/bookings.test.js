const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSettings } = require('../logic/settings.js');
const { freeTimes, bookingDates, validateBooking, pickWinner } = require('../logic/bookings.js');
const { settingRows, booking } = require('./helpers.js');

const settings = parseSettings(settingRows());
const MON = '2027-01-11';
const SUNDAY_NOON = '2027-01-10 12:00';
const ask = (changes = {}) => ({
  date: MON, start_time: '10:00', customer_name: 'Ali', email: 'me+ali@example.com', phone: '0300 1234567', ...changes,
});
const code = (input, rows = []) => validateBooking(input, settings, rows, SUNDAY_NOON).code;

test('an empty day has 16 times, 09:00 to 16:30', () => {
  const t = freeTimes(settings, [], MON, SUNDAY_NOON);
  assert.equal(t.length, 16);
  assert.equal(t[0], '09:00');
  assert.equal(t.at(-1), '16:30');
});
test('booked, confirmed and checking hold a time', () => {
  for (const status of ['booked', 'confirmed', 'checking']) {
    const t = freeTimes(settings, [booking({ status })], MON, SUNDAY_NOON);
    assert.equal(t.length, 15);
    assert.ok(!t.includes('10:00'));
  }
});
test('cancelled and rejected free the time', () => {
  for (const status of ['cancelled', 'rejected']) {
    assert.equal(freeTimes(settings, [booking({ status })], MON, SUNDAY_NOON).length, 16);
  }
});
test('respects the notice time on the same day', () => {
  assert.equal(freeTimes(settings, [], MON, '2027-01-11 08:15')[0], '10:30');
});
test('no times on Sunday, a closed date, too far ahead or in the past', () => {
  assert.deepEqual(freeTimes(settings, [], '2027-01-17', SUNDAY_NOON), []);
  const closed = parseSettings(settingRows({ closed_dates: MON }));
  assert.deepEqual(freeTimes(closed, [], MON, SUNDAY_NOON), []);
  assert.deepEqual(freeTimes(settings, [], '2027-01-25', SUNDAY_NOON), []);
  assert.deepEqual(freeTimes(settings, [], '2027-01-09', SUNDAY_NOON), []);
});
test('a half-finished or strange date gives no times', () => {
  for (const d of ['', undefined, '2027-13-40', '11/01/2027', '2027-02-30']) {
    assert.deepEqual(freeTimes(settings, [], d, SUNDAY_NOON), []);
  }
});
test('an older booking still blocks after slot length changes', () => {
  const hour = parseSettings(settingRows({ slot_minutes: '60' }));
  const t = freeTimes(hour, [booking({ start_time: '10:30' })], MON, SUNDAY_NOON);
  assert.ok(!t.includes('10:00') && !t.includes('11:00') && t.includes('12:00'));
});
test('bookingDates lists open days only, up to the limit', () => {
  const d = bookingDates(settings, SUNDAY_NOON);
  assert.equal(d[0], MON);
  assert.ok(!d.includes('2027-01-17'));
  assert.equal(d.at(-1), '2027-01-23');
});

test('a good request is ok', () => assert.equal(code(ask()), 'ok'));
test('names with a formula, Urdu or emoji are ok', () => {
  for (const customer_name of ['=1+1', 'علی احمد', 'Ali 😀']) assert.equal(code(ask({ customer_name })), 'ok');
});
test('refuses bad details', () => {
  assert.equal(code(ask({ customer_name: '  ' })), 'bad_name');
  assert.equal(code(ask({ customer_name: 'x'.repeat(200) })), 'bad_name');
  assert.equal(code(ask({ email: 'me@' })), 'bad_email');
  assert.equal(code(ask({ phone: 'abc' })), 'bad_phone');
  assert.equal(code(ask({ start_time: '10:10' })), 'bad_time');
  assert.equal(code({}), 'bad_name');
  assert.equal(code(undefined), 'bad_name');
});
test('demo mode only allows listed emails and their plus versions', () => {
  assert.equal(code(ask({ email: 'stranger@example.com' })), 'not_allowed');
  assert.equal(code(ask({ email: 'ME+Two@Example.com' })), 'ok');
  assert.equal(code(ask({ email: 'notme@example.com' })), 'not_allowed');
  const open = parseSettings(settingRows({ demo_mode: 'no' }));
  assert.equal(validateBooking(ask({ email: 'stranger@example.com' }), open, [], SUNDAY_NOON).code, 'ok');
});
test('taken by someone else, or already yours', () => {
  assert.equal(code(ask(), [booking()]), 'taken');
  assert.equal(code(ask(), [booking({ email: 'ME+ali@example.com' })]), 'already_yours');
});
test('at most three future bookings per email', () => {
  const three = ['11:00', '12:00', '13:00'].map((start_time) => booking({ start_time, email: 'me+ali@example.com' }));
  assert.equal(code(ask(), three), 'too_many');
  three[0].status = 'cancelled';
  assert.equal(code(ask(), three), 'ok');
});

test('first row wins, second loses', () => {
  const rows = [booking({ booking_id: 'A', status: 'checking' }), booking({ booking_id: 'B', status: 'checking' })];
  assert.equal(pickWinner(rows, 'A'), 'won');
  assert.equal(pickWinner(rows, 'B'), 'lost');
});
test('a cancelled first row does not block', () => {
  const rows = [booking({ booking_id: 'A', status: 'cancelled' }), booking({ booking_id: 'B', status: 'checking' })];
  assert.equal(pickWinner(rows, 'B'), 'won');
});
test('a booking that is not in the Sheet is missing', () => {
  assert.equal(pickWinner([booking()], 'NOPE'), 'missing');
});
