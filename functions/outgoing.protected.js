// @ts-check
const rules = require(typeof Runtime !== 'undefined' ? Runtime.getFunctions()['rules'].path : './rules.private.js');
const store = require(typeof Runtime !== 'undefined' ? Runtime.getFunctions()['store'].path : './store.private.js');

const VOICE = { voice: /** @type {const} */ ('Polly.Joanna-Neural') };
const MSG = {
  notOnList: "Sorry, that number isn't on your list. Ask Mom or Dad to add it.",
  hours: 'Phone time is over for now. Try again later.',
  phoneOff: 'The phone is turned off right now.',
  broken: "Sorry, the phone isn't working right now. Try again later.",
};

/** User part of a SIP URI like `sip:4145551234@host;params` (also tolerates `"Name" <sip:...>`). */
const sipUser = (/** @type {unknown} */ uri) => {
  const m = /sips?:([^@;>]*)@/i.exec(String(uri || ''));
  return m ? m[1] : '';
};

/** @type {import('@twilio-labs/serverless-runtime-types/types').ServerlessFunctionSignature} */
exports.handler = async (context, event, callback) => {
  const twiml = new Twilio.twiml.VoiceResponse();
  const say = (/** @type {string} */ m) => {
    twiml.say(VOICE, m);
    twiml.hangup();
    return callback(null, twiml);
  };
  const digits = sipUser(event.To).replace(/\D/g, '');

  // Emergency first: no Sync, no other checks.
  if (digits === '911' || digits === '933') {
    twiml.dial({ callerId: context.KID_NUMBER }).number(digits);
    return callback(null, twiml);
  }

  // Defense in depth: only our registered HT801 may place calls.
  if (sipUser(event.From) !== context.SIP_USERNAME) return say(MSG.notOnList);

  try {
    const to = rules.toE164(digits);
    if (!to) return say(MSG.notOnList);
    const client = context.getTwilioClient();
    const sid = context.SYNC_SERVICE_SID;
    const [contact, settings] = await Promise.all([store.getContact(client, sid, to), store.getSettings(client, sid)]);
    const d = rules.decide({ contact, direction: 'out', now: new Date(), settings });
    if (d.allow) {
      twiml.dial({ callerId: context.KID_NUMBER, answerOnBridge: true }).number(to);
      return callback(null, twiml);
    }
    return say(d.reason === 'hours' ? MSG.hours : d.reason === 'phoneOff' ? MSG.phoneOff : MSG.notOnList);
  } catch (e) {
    console.error('outgoing failed', e);
    const t = new Twilio.twiml.VoiceResponse();
    t.say(VOICE, MSG.broken);
    t.hangup();
    return callback(null, t);
  }
};
