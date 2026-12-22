// @ts-check
// Sync helper for other Functions.
// Pattern for loading a private function inside a handler (copy this line):
//   const rules = require(Runtime.getFunctions()['rules'].path);
// The ternary below falls back to a relative path outside the Twilio runtime.
const rules = require(typeof Runtime !== 'undefined' ? Runtime.getFunctions()['rules'].path : './rules.private.js');

/** @param {any} e */
const is404 = (e) => e && (e.status === 404 || e.code === 20404);

/**
 * @param {any} client
 * @param {string} sid
 */
const sync = (client, sid) => client.sync.v1.services(sid);

/** Run fn; return `fallback` on 404. */
async function orElse(/** @type {() => Promise<any>} */ fn, /** @type {any} */ fallback) {
  try {
    return await fn();
  } catch (e) {
    if (is404(e)) return fallback;
    throw e;
  }
}

/** @returns {Promise<import('./rules.private.js').Settings>} */
async function getSettings(/** @type {any} */ client, /** @type {string} */ serviceSid) {
  const doc = await orElse(() => sync(client, serviceSid).documents('settings').fetch(), null);
  return doc ? doc.data : rules.DEFAULT_SETTINGS;
}

async function putSettings(/** @type {any} */ client, /** @type {string} */ serviceSid, /** @type {any} */ settings) {
  const docs = sync(client, serviceSid).documents;
  try {
    await docs('settings').update({ data: settings });
  } catch (e) {
    if (!is404(e)) throw e;
    await docs.create({ uniqueName: 'settings', data: settings });
  }
}

async function getContact(/** @type {any} */ client, /** @type {string} */ serviceSid, /** @type {string} */ e164) {
  const item = await orElse(() => sync(client, serviceSid).syncMaps('contacts').syncMapItems(e164).fetch(), null);
  return item ? item.data : null;
}

async function listContacts(/** @type {any} */ client, /** @type {string} */ serviceSid) {
  const items = await orElse(() => sync(client, serviceSid).syncMaps('contacts').syncMapItems.list(), []);
  return items
    .map((/** @type {any} */ i) => ({ number: i.key, ...i.data }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => String(a.name).localeCompare(String(b.name)));
}

async function putContact(
  /** @type {any} */ client,
  /** @type {string} */ serviceSid,
  /** @type {string} */ e164,
  /** @type {any} */ data,
) {
  const svc = sync(client, serviceSid);
  try {
    await svc.syncMaps('contacts').syncMapItems(e164).update({ data });
    return;
  } catch (e) {
    if (!is404(e)) throw e;
  }
  // Item or map is missing. Try creating the item; on 404 create the map first.
  try {
    await svc.syncMaps('contacts').syncMapItems.create({ key: e164, data });
  } catch (e) {
    if (!is404(e)) throw e;
    await svc.syncMaps.create({ uniqueName: 'contacts' });
    await svc.syncMaps('contacts').syncMapItems.create({ key: e164, data });
  }
}

async function deleteContact(/** @type {any} */ client, /** @type {string} */ serviceSid, /** @type {string} */ e164) {
  await orElse(() => sync(client, serviceSid).syncMaps('contacts').syncMapItems(e164).remove(), null);
}

module.exports = { getSettings, putSettings, getContact, listContacts, putContact, deleteContact };
