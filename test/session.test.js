const test = require('node:test');
const assert = require('node:assert');
const { sign, verify, checkPassword } = require('../functions/session.private.js');

const PW = 'correct horse battery staple';
const NOW = 1_700_000_000_000;

test('round trip', () => assert.ok(verify(PW, sign(PW, NOW + 1000), NOW)));
test('expired', () => assert.ok(!verify(PW, sign(PW, NOW - 1), NOW)));
test('tampered mac', () => {
  const [e, m] = sign(PW, NOW + 1000).split('.');
  assert.ok(!verify(PW, `${e}.${(m[0] === '0' ? '1' : '0') + m.slice(1)}`, NOW));
});
test('tampered expiry', () => {
  const [, m] = sign(PW, NOW + 1000).split('.');
  assert.ok(!verify(PW, `${NOW + 999999}.${m}`, NOW));
});
test('wrong password', () => assert.ok(!verify('another password!', sign(PW, NOW + 1000), NOW)));
test('malformed values', () => {
  const mac = 'a'.repeat(64);
  for (const v of ['', '.', 'abc', `${NOW + 1000}`, `${NOW + 1000}.zz${mac.slice(2)}`, `${NOW + 1000}.${mac.slice(1)}`, `${NOW + 1000}.${mac}0`, undefined, null, 5, {}]) {
    assert.strictEqual(verify(PW, v, NOW), false);
  }
});
test('checkPassword', () => {
  assert.ok(checkPassword(PW, PW));
  assert.ok(!checkPassword('nope', PW));
  assert.ok(!checkPassword(undefined, PW));
  assert.ok(!checkPassword('', ''));
});
