// @ts-check
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SETTINGS, decide, toE164, validateSettings } = require('../functions/rules.private.js');

const c = (/** @type {object} */ o = {}) => ({ name: 'Gran', allowIn: true, allowOut: true, ignoreHours: false, ...o });
// Defaults: Fri/Sat nights are weekend. 2026-07-06 is a Monday, 2026-07-04 Saturday.
const run = (/** @type {string} */ iso, /** @type {any} */ contact = c(), /** @type {any} */ settings = DEFAULT_SETTINGS) =>
  decide({ contact, direction: 'in', now: new Date(iso), settings });
const ok = (/** @type {string} */ iso) => assert.deepEqual(run(iso), { allow: true }, iso);
const no = (/** @type {string} */ iso) => assert.deepEqual(run(iso), { allow: false, reason: 'hours' }, iso);

test('unknown contact', () => {
  assert.deepEqual(run('2026-07-06T12:00:00-05:00', null), { allow: false, reason: 'unknown' });
});

test('direction blocked', () => {
  const now = new Date('2026-07-06T12:00:00-05:00');
  assert.deepEqual(decide({ contact: c({ allowIn: false }), direction: 'in', now, settings: DEFAULT_SETTINGS }), { allow: false, reason: 'direction' });
  assert.deepEqual(decide({ contact: c({ allowOut: false }), direction: 'out', now, settings: DEFAULT_SETTINGS }), { allow: false, reason: 'direction' });
  assert.deepEqual(decide({ contact: c({ allowOut: false }), direction: 'in', now, settings: DEFAULT_SETTINGS }), { allow: true });
});

test('phoneOff and ignoreHours', () => {
  const off = { ...DEFAULT_SETTINGS, phoneOff: true };
  assert.deepEqual(run('2026-07-06T12:00:00-05:00', c(), off), { allow: false, reason: 'phoneOff' });
  assert.deepEqual(run('2026-07-06T12:00:00-05:00', c({ ignoreHours: true }), off), { allow: true });
  assert.deepEqual(run('2026-07-06T03:00:00-05:00', c({ ignoreHours: true })), { allow: true });
  // direction still enforced before ignoreHours
  assert.deepEqual(run('2026-07-06T12:00:00-05:00', c({ ignoreHours: true, allowIn: false })), { allow: false, reason: 'direction' });
});

test('weekday hours', () => {
  no('2026-07-06T07:59:00-05:00'); // Mon
  ok('2026-07-06T08:00:00-05:00');
  ok('2026-07-06T19:59:00-05:00');
  no('2026-07-06T20:00:00-05:00');
});

test('weekend hours', () => {
  ok('2026-07-03T20:30:00-05:00'); // Fri evening is a weekend night
  no('2026-07-03T21:00:00-05:00');
  no('2026-07-04T08:59:00-05:00'); // Sat morning follows Fri night: on at 09:00
  ok('2026-07-04T09:00:00-05:00');
  no('2026-07-05T08:30:00-05:00'); // Sun morning follows Sat night
  ok('2026-07-05T09:00:00-05:00');
  no('2026-07-05T20:30:00-05:00'); // Sun is a school night: off 20:00
  ok('2026-07-06T08:00:00-05:00'); // Mon follows Sun night (school)
});

test('DST does not shift local hours', () => {
  for (const [summer, winter] of [
    ['2026-07-06T07:59:00-05:00', '2026-01-05T07:59:00-06:00'],
    ['2026-07-06T08:00:00-05:00', '2026-01-05T08:00:00-06:00'],
    ['2026-07-06T19:59:00-05:00', '2026-01-05T19:59:00-06:00'],
    ['2026-07-06T20:00:00-05:00', '2026-01-05T20:00:00-06:00'],
  ]) assert.deepEqual(run(summer), run(winter));
});

test('DST transition days at 08:30 local', () => {
  // Sun 2026-03-08 and Sun 2026-11-01: Saturday night is a weekend night (on at 09:00), so 08:30 is blocked.
  no('2026-03-08T08:30:00-05:00');
  no('2026-11-01T08:30:00-06:00');
  // Same local time on the following Mondays is allowed.
  ok('2026-03-09T08:30:00-05:00');
  ok('2026-11-02T08:30:00-06:00');
});

test('toE164', () => {
  for (const s of ['(414) 555-1234', '414.555.1234', '+1 414 555 1234', '14145551234', '4145551234'])
    assert.equal(toE164(s), '+14145551234', s);
  for (const s of ['', '555-1234', '114 555 1234', '414 155 1234', '24145551234', '+44 20 7946 0958', '911', null, 5])
    assert.equal(toE164(s), null, String(s));
});

test('validateSettings', () => {
  const clone = () => JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  assert.deepEqual(validateSettings(clone()), DEFAULT_SETTINGS);
  const bad = (/** @type {(s: any) => void} */ f) => { const s = clone(); f(s); assert.throws(() => validateSettings(s), Error); };
  bad((s) => { s.schedules.school.on = '20:00'; });
  bad((s) => { s.schedules.weekend.on = '22:00'; });
  bad((s) => { s.schedules.school.on = '8:00'; });
  bad((s) => { s.schedules.school.off = '24:00'; });
  bad((s) => { s.schedules.weekend.off = '21:60'; });
  bad((s) => { s.weekendNights = [5, 5]; });
  bad((s) => { s.weekendNights = [7]; });
  bad((s) => { s.weekendNights = ['5']; });
  bad((s) => { s.phoneOff = 'no'; });
  assert.throws(() => validateSettings(null), Error);
});
