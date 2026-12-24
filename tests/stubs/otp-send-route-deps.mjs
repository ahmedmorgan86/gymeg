// Test-only doubles for the modules app/api/session/otp/route.ts reaches out to.
// publicSendResponse is re-exported from the real module on purpose: the answer the
// route gives a visitor has to be the real one, not a stand-in.
export {publicSendResponse,channelBlocked,recordChannelOutcome} from '../../app/lib/otp-delivery-log.ts';

export const control = {
  attemptCalls: [],
  attemptGate: null,
  attemptFails: false,
  sendCalls: [],
  sendAnswer: async () => ({error: null}),
  rate: {allowed: true, outage: false, retryAfter: 60},
  origin: true,
  auth: {
    sendPhoneOtp: async (phone) => {
      control.sendCalls.push(phone);
      return control.sendAnswer(phone);
    },
    verifyPhoneOtp: async () => ({data: {session: {}}, error: null}),
  },
};

export function reset() {
  control.attemptCalls = [];
  control.attemptGate = null;
  control.attemptFails = false;
  control.sendCalls = [];
  control.sendAnswer = async () => ({error: null});
  control.rate = {allowed: true, outage: false, retryAfter: 60};
  control.origin = true;
}

export async function recordAttempt(phone) {
  control.attemptCalls.push(phone);
  if (control.attemptGate) await control.attemptGate();
  if (control.attemptFails) throw new Error('the database is down');
}

export async function serverAuth() {
  return {auth: control.auth};
}

export function sameOrigin() {
  return control.origin;
}

export async function consumeAuthRateLimit() {
  return {...control.rate};
}

export async function waitForDeliveryOutcome() {
  return null;
}
