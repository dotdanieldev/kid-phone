// @ts-check
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'functions');
const p = (/** @type {string} */ n) => path.join(dir, n);
// @ts-ignore
global.Twilio = require('twilio');
// @ts-ignore
global.Runtime = { getFunctions: () => ({ rules: { path: p('rules.private.js') }, store: { path: p('store.private.js') } }) };

/** Fake store, installed in require.cache before the handlers load. */
const db = { /** @type {any} */ contacts: {}, /** @type {any} */ settings: null, fail: false };
const rules = require(p('rules.private.js'));
const storePath = p('store.private.js');
require.cache[storePath] = /** @type {any} */ ({
  id: storePath, filename: storePath, loaded: true, children: [], paths: [],
  exports: {
    getContact: async (/** @type {any} */ _c, /** @type {any} */ _s, /** @type {string} */ n) => {
      if (db.fail) throw new Error('sync down');
      return db.contacts[n] || null;
    },
    getSettings: async () => {
      if (db.fail) throw new Error('sync down');
      return db.settings || rules.DEFAULT_SETTINGS;
    },
  },
});

const incoming = require(p('incoming.protected.js')).handler;
const status = require(p('incoming-status.protected.js')).handler;
const outgoing = require(p('outgoing.protected.js')).handler;

const ctx = {
  SYNC_SERVICE_SID: 'IS1', SIP_DOMAIN: 'kp.sip.twilio.com', SIP_USERNAME: 'kidphone', KID_NUMBER: '+14145550000',
  getTwilioClient: () => ({}),
};
const run = async (/** @type {any} */ h, /** @type {any} */ ev) =>
  String(await new Promise((res, rej) => h(ctx, ev, (/** @type {any} */ e, /** @type {any} */ r) => (e ? rej(e) : res(r)))));

const GRANDMA = { name: 'Grandma', allowIn: true, allowOut: true, ignoreHours: true };
const out = (/** @type {string} */ to, from = 'sip:kidphone@kp.sip.twilio.com') => ({ To: `sip:${to}@kp.sip.twilio.com;user=phone`, From: from });

beforeEach(() => { db.contacts = {}; db.settings = null; db.fail = false; });

test('outgoing 911 works even when Sync is down', async () => {
  db.fail = true;
  const x = await run(outgoing, out('911'));
  assert.match(x, /<Dial callerId="\+14145550000"><Number>911<\/Number><\/Dial>/);
});

test('outgoing unknown number', async () => {
  assert.match(await run(outgoing, out('4145551234')), /isn't on your list|isn&apos;t on your list/);
});

test('outgoing allowed', async () => {
  db.contacts['+14145551234'] = GRANDMA;
  const x = await run(outgoing, out('4145551234'));
  assert.match(x, /<Dial callerId="\+14145550000" answerOnBridge="true"><Number>\+14145551234<\/Number><\/Dial>/);
});

test('outgoing from wrong SIP user is refused', async () => {
  db.contacts['+14145551234'] = GRANDMA;
  assert.doesNotMatch(await run(outgoing, out('4145551234', 'sip:evil@x.sip.twilio.com')), /<Dial/);
});

test('outgoing phone off', async () => {
  db.contacts['+14145551234'] = { ...GRANDMA, ignoreHours: false };
  db.settings = { ...rules.DEFAULT_SETTINGS, phoneOff: true };
  assert.match(await run(outgoing, out('4145551234')), /turned off/);
});

test('outgoing outside hours', async (t) => {
  db.contacts['+14145551234'] = { ...GRANDMA, ignoreHours: false };
  db.settings = { ...rules.DEFAULT_SETTINGS, schedules: { school: { on: '00:00', off: '00:01' }, weekend: { on: '00:00', off: '00:01' } } };
  const { minutes } = { minutes: Number(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(':', '')) };
  if (minutes === 0) return t.skip('inside the 1-minute window');
  assert.match(await run(outgoing, out('4145551234')), /Phone time is over/);
});

test('outgoing Sync error says phone is not working', async (t) => {
  t.mock.method(console, 'error', () => {}); // expected error log
  db.fail = true;
  assert.match(await run(outgoing, out('4145551234')), /isn't working|isn&apos;t working/);
});

test('incoming unknown and anonymous are rejected', async () => {
  assert.match(await run(incoming, { From: '+14145559999' }), /<Reject/);
  assert.match(await run(incoming, { From: 'anonymous' }), /<Reject/);
});

test('incoming allowed dials SIP with display name', async () => {
  db.contacts['+14145551234'] = { ...GRANDMA, name: ' Grandma\n' };
  const x = await run(incoming, { From: '+14145551234' });
  assert.match(x, /<Dial timeout="30" callerId="\+14145551234" action="\/incoming-status" callerDisplayName="Grandma">/);
  assert.match(x, /<Sip>sip:kidphone@kp\.sip\.twilio\.com;secure=true<\/Sip>/);
});

test('incoming phone off gets the closed message', async () => {
  db.contacts['+14145551234'] = { ...GRANDMA, ignoreHours: false };
  db.settings = { ...rules.DEFAULT_SETTINGS, phoneOff: true };
  assert.match(await run(incoming, { From: '+14145551234' }), /can't take calls|can&apos;t take calls/);
});

test('incoming Sync error fails safe', async (t) => {
  t.mock.method(console, 'error', () => {}); // expected error log
  db.fail = true;
  const x = await run(incoming, { From: '+14145551234' });
  assert.match(x, /Hangup/);
  assert.doesNotMatch(x, /<Dial/);
});

test('incoming-status', async () => {
  assert.match(await run(status, { DialCallStatus: 'no-answer' }), /Nobody's answering|Nobody&apos;s answering/);
  assert.doesNotMatch(await run(status, { DialCallStatus: 'completed' }), /Say/);
});
