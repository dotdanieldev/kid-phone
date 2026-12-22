// @ts-check
// Pure rules module: no Twilio imports.

/**
 * @typedef {{off: string, on: string}} Schedule
 * @typedef {{phoneOff: boolean, schedules: {school: Schedule, weekend: Schedule}, weekendNights: number[]}} Settings
 * @typedef {{name: string, allowIn: boolean, allowOut: boolean, ignoreHours: boolean}} Contact
 * @typedef {{allow: true} | {allow: false, reason: 'unknown'|'direction'|'phoneOff'|'hours'}} Decision
 */

/** @type {Settings} */
const DEFAULT_SETTINGS = {
  phoneOff: false,
  schedules: {
    school: { off: '20:00', on: '08:00' },
    weekend: { off: '21:00', on: '09:00' },
  },
  weekendNights: [5, 6], // by the evening's weekday, 0=Sun .. 6=Sat
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** @param {string} hhmm */
const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * @param {Date} now
 * @returns {{day: number, minutes: number}} Central Time weekday (0=Sun) and minutes since midnight
 */
function localTime(now) {
  /** @type {Record<string, string>} */
  const p = {};
  for (const part of fmt.formatToParts(now)) p[part.type] = part.value;
  return { day: DAYS.indexOf(p.weekday), minutes: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}

/**
 * @param {Settings} settings
 * @param {Date} now
 */
function withinHours(settings, now) {
  const { day, minutes } = localTime(now);
  const sched = (/** @type {number} */ d) =>
    settings.weekendNights.includes(d) ? settings.schedules.weekend : settings.schedules.school;
  return minutes >= toMinutes(sched((day + 6) % 7).on) && minutes < toMinutes(sched(day).off);
}

/**
 * @param {{contact: Contact | null | undefined, direction: 'in'|'out', now: Date, settings: Settings}} args
 * @returns {Decision}
 */
function decide({ contact, direction, now, settings }) {
  if (!contact) return { allow: false, reason: 'unknown' };
  if (!(direction === 'in' ? contact.allowIn : contact.allowOut)) return { allow: false, reason: 'direction' };
  if (contact.ignoreHours) return { allow: true };
  if (settings.phoneOff) return { allow: false, reason: 'phoneOff' };
  if (!withinHours(settings, now)) return { allow: false, reason: 'hours' };
  return { allow: true };
}

/**
 * Normalize US/Canada NANP input to +1XXXXXXXXXX, or null.
 * @param {unknown} input
 * @returns {string | null}
 */
function toE164(input) {
  if (typeof input !== 'string') return null;
  let d = input.replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? `+1${d}` : null;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * @param {any} obj
 * @returns {Settings} cleaned settings; throws Error with a friendly message
 */
function validateSettings(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Settings are missing.');
  if (typeof obj.phoneOff !== 'boolean') throw new Error('"Phone off" must be on or off.');
  /** @type {any} */
  const schedules = {};
  for (const [key, label] of /** @type {const} */ ([['school', 'Weekday'], ['weekend', 'Weekend']])) {
    const s = obj.schedules && obj.schedules[key];
    if (!s || !HHMM.test(s.off) || !HHMM.test(s.on)) throw new Error(`${label} times must look like 08:00.`);
    if (toMinutes(s.on) >= toMinutes(s.off)) {
      throw new Error(`${label}: the morning time must be earlier than the evening time.`);
    }
    schedules[key] = { off: s.off, on: s.on };
  }
  const n = obj.weekendNights;
  if (!Array.isArray(n) || !n.every((x) => Number.isInteger(x) && x >= 0 && x <= 6) || new Set(n).size !== n.length) {
    throw new Error('Weekend nights must be unique days from 0 (Sun) to 6 (Sat).');
  }
  return { phoneOff: obj.phoneOff, schedules, weekendNights: [...n].sort((a, b) => a - b) };
}

module.exports = { DEFAULT_SETTINGS, decide, toE164, validateSettings };
