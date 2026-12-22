// @ts-check
const VOICE = { voice: /** @type {const} */ ('Polly.Joanna-Neural') };
const MSG = { noAnswer: "Nobody's answering right now. Please try again later." };

/** @type {import('@twilio-labs/serverless-runtime-types/types').ServerlessFunctionSignature} */
exports.handler = (context, event, callback) => {
  const twiml = new Twilio.twiml.VoiceResponse();
  if (!['completed', 'answered'].includes(event.DialCallStatus)) twiml.say(VOICE, MSG.noAnswer);
  twiml.hangup();
  callback(null, twiml);
};
