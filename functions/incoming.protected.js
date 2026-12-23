// @ts-check
const rules = require(typeof Runtime !== 'undefined' ? Runtime.getFunctions()['rules'].path : './rules.private.js');
const store = require(typeof Runtime !== 'undefined' ? Runtime.getFunctions()['store'].path : './store.private.js');

const VOICE = { voice: /** @type {const} */ ('Polly.Joanna-Neural') };
const MSG = {
  closed: "Hi! The kids can't take calls right now. Please try again later.",
};

/** Display name for the SIP From header: trimmed, control chars stripped, 2-255 chars, else undefined. */
const displayName = (/** @type {unknown} */ name) => {
  const s = typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  return s.length >= 2 && s.length <= 255 ? s : undefined;
};

/** @type {import('@twilio-labs/serverless-runtime-types/types').ServerlessFunctionSignature} */
exports.handler = async (context, event, callback) => {
  const twiml = new Twilio.twiml.VoiceResponse();
  try {
    const from = rules.toE164(event.From);
    if (!from) {
      twiml.reject();
      return callback(null, twiml);
    }
    const client = context.getTwilioClient();
    const sid = context.SYNC_SERVICE_SID;
    const [contact, settings] = await Promise.all([store.getContact(client, sid, from), store.getSettings(client, sid)]);
    const d = rules.decide({ contact, direction: 'in', now: new Date(), settings });
    if (d.allow) {
      /** @type {any} */
      const attrs = { timeout: 30, callerId: from, action: '/incoming-status' };
      const name = displayName(contact.name);
      if (name) attrs.callerDisplayName = name;
      // secure=true makes Twilio offer SRTP over TLS. The domain's Secure Media setting covers only
      // calls into Twilio; without this the offer is plain RTP and the HT801 (SRTP forced) answers 488.
      twiml.dial(attrs).sip(`sip:${context.SIP_USERNAME}@${context.SIP_DOMAIN};secure=true`);
    } else if (d.reason === 'unknown' || d.reason === 'direction') {
      twiml.reject();
    } else {
      twiml.say(VOICE, MSG.closed);
      twiml.hangup();
    }
  } catch (e) {
    // Fail safe: never ring the kids' phone on error.
    console.error('incoming failed', e);
    const t = new Twilio.twiml.VoiceResponse();
    t.say(VOICE, MSG.closed);
    t.hangup();
    return callback(null, t);
  }
  return callback(null, twiml);
};
