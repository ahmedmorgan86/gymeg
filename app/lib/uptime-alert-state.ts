// The states the uptime alert accepts, and the words it sends for each.
//
// An absent or unknown state used to fall through the same ternary as "down", so a call with an
// empty body sent the owner a message saying GymEG was not responding while the site answered 200
// throughout - which is what happened on 17 Dec during a route audit. The state is now validated
// before it can reach the alert path, and anything else is a 400 with no side effect.
export const ALERT_STATES = ['down', 'slow', 'test'] as const;
export type AlertState = (typeof ALERT_STATES)[number];

export function alertStateOf(body: unknown): {state: AlertState} | {error: string} {
  const value = body && typeof body === 'object' ? (body as {state?: unknown}).state : undefined;
  if (typeof value !== 'string' || !(ALERT_STATES as readonly string[]).includes(value)) {
    return {error: 'state must be one of down, slow or test'};
  }
  return {state: value as AlertState};
}

export function alertText(state: AlertState, seconds: unknown): string {
  const value = Number(seconds);
  const detail = Number.isFinite(value) && value > 0 ? `${value.toFixed(1)}s` : '-';
  if (state === 'test') return 'اختبار تنبيه GymEG: هذه رسالة تجربة وليست عطلًا. / GymEG alert test: this is a test message, not an outage.';
  if (state === 'slow') return `تنبيه: موقع GymEG بطيء الآن (${detail}). / GymEG is slow right now (${detail}).`;
  return 'تنبيه: موقع GymEG لا يستجيب الآن. / GymEG is not responding right now.';
}
