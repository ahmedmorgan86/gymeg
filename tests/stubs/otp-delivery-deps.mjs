// Test-only doubles for the four modules app/lib/otp-delivery.ts reaches out to.
// The pool hands out one connection, the way a pool of size one would, so a
// transaction left open by one call is visible to the next caller.
let pool = null;

export function __setPool(next) {
  pool = next;
}

export function getPool() {
  if (!pool) throw new Error('test did not install a pool');
  return pool;
}

export const sent = {worker: 0, sms: []};

export function wakeWppWorker(reason) {
  sent.worker += 1;
  return {reason};
}

export async function resolveSmsConnection(owner, branch) {
  return {owner, branch, from: 'test'};
}

export async function submitSms(config, to, text) {
  sent.sms.push({config, to, text});
  return {ok: true};
}

export function __reset() {
  sent.worker = 0;
  sent.sms.length = 0;
}
