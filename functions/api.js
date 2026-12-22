// @ts-check
// Admin API. Public Function with its own auth (signed session cookie).
const rules = require(Runtime.getFunctions()['rules'].path);
const store = require(Runtime.getFunctions()['store'].path);
const session = require(Runtime.getFunctions()['session'].path);

// Twilio rejects cookies with Max-Age/Expires over 24h, so the cookie is a browser-session
// cookie (no lifetime) and the 30-day limit is enforced by the signed expiry in its value.
const SESSION_MS = 30 * 24 * 3600 * 1000;
const COOKIE = '__Host-kp_session'; // __Host- blocks other *.twil.io sites from setting it (twil.io is not on the PSL)
const ATTRS = ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/'];

/**
 * @param {number} status
 * @param {any} body
 * @param {(e: any, r: any) => void} callback
 * @param {(res: any) => void} [extra]
 */
function reply(status, body, callback, extra) {
  const res = new Twilio.Response();
  res.setStatusCode(status);
  res.appendHeader('Content-Type', 'application/json');
  res.appendHeader('Cache-Control', 'no-store');
  res.setBody(body); // the runtime serializes objects itself; stringifying here double-encodes
  if (extra) extra(res);
  callback(null, res);
}

exports.handler = async (context, event, callback) => {
  /** @param {number} s @param {string} error */
  const fail = (s, error) => reply(s, { ok: false, error }, callback);
  try {
    const headers = (event.request && event.request.headers) || {};
    const ct = String(headers['content-type'] || '');
    if (headers['x-kp'] !== '1' || !ct.startsWith('application/json')) return fail(400, 'bad request');

    const password = context.ADMIN_PASSWORD;
    if (typeof password !== 'string' || password.length < 20) return fail(500, 'server not configured');

    const { action } = event;
    if (action === 'login') {
      if (!session.checkPassword(event.password, password)) return fail(401, 'wrong password');
      const value = session.sign(password, Date.now() + SESSION_MS);
      return reply(200, { ok: true }, callback, (res) => res.setCookie(COOKIE, value, ATTRS));
    }

    const cookies = (event.request && event.request.cookies) || {};
    if (!session.verify(password, cookies[COOKIE], Date.now())) return fail(401, 'not signed in');

    if (action === 'logout') {
      return reply(200, { ok: true }, callback, (res) => res.setCookie(COOKIE, '', [...ATTRS, 'Max-Age=0']));
    }

    const client = context.getTwilioClient();
    const sid = context.SYNC_SERVICE_SID;

    if (action === 'get') {
      const [contacts, settings] = await Promise.all([store.listContacts(client, sid), store.getSettings(client, sid)]);
      return reply(200, { ok: true, contacts, settings, kidNumber: context.KID_NUMBER }, callback);
    }

    if (action === 'putContact') {
      const number = rules.toE164(event.number);
      if (!number) return fail(400, 'Enter a 10-digit US or Canada number.');
      const name = typeof event.name === 'string' ? event.name.trim() : '';
      if (!name || name.length > 60) return fail(400, 'Name is required (60 characters max).');
      await store.putContact(client, sid, number, {
        name,
        allowIn: event.allowIn === true,
        allowOut: event.allowOut === true,
        ignoreHours: event.ignoreHours === true,
      });
      const prev = event.previousNumber ? rules.toE164(event.previousNumber) : null;
      if (prev && prev !== number) await store.deleteContact(client, sid, prev);
      return reply(200, { ok: true, number }, callback);
    }

    if (action === 'deleteContact') {
      const number = rules.toE164(event.number);
      if (!number) return fail(400, 'Bad number.');
      await store.deleteContact(client, sid, number);
      return reply(200, { ok: true }, callback);
    }

    if (action === 'putSettings') {
      let settings;
      try {
        settings = rules.validateSettings(event.settings);
      } catch (e) {
        return fail(400, e instanceof Error ? e.message : 'Invalid settings.');
      }
      await store.putSettings(client, sid, settings);
      return reply(200, { ok: true, settings }, callback);
    }

    return fail(400, 'unknown action');
  } catch (e) {
    console.error(e);
    return fail(500, 'server error');
  }
};
