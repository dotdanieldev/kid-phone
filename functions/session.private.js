// @ts-check
// Session cookie helpers: value = `${expiryMs}.${hex HMAC-SHA256(key, expiryMs)}`,
// key = sha256("kp-session:" + password). Changing the password invalidates every session.
const crypto = require('crypto');

/** @param {string} s */
const sha256 = (s) => crypto.createHash('sha256').update(s).digest();

/** @param {string} password */
const key = (password) => sha256('kp-session:' + password);

/**
 * @param {string} password
 * @param {number} expiryMs
 */
function sign(password, expiryMs) {
  const exp = String(expiryMs);
  return `${exp}.${crypto.createHmac('sha256', key(password)).update(exp).digest('hex')}`;
}

/**
 * @param {string} password
 * @param {unknown} cookieValue
 * @param {number} nowMs
 */
function verify(password, cookieValue, nowMs) {
  if (typeof cookieValue !== 'string' || !password) return false;
  const m = /^(\d{1,16})\.([0-9a-f]{64})$/.exec(cookieValue);
  if (!m) return false;
  if (!(Number(m[1]) > nowMs)) return false;
  const want = Buffer.from(sign(password, Number(m[1])).split('.')[1], 'hex');
  const got = Buffer.from(m[2], 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/**
 * Constant-time compare via equal-length digests.
 * @param {unknown} input
 * @param {string} actual
 */
function checkPassword(input, actual) {
  if (typeof input !== 'string' || !actual) return false;
  return crypto.timingSafeEqual(sha256(input), sha256(actual));
}

module.exports = { sign, verify, checkPassword };
