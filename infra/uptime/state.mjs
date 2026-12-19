// The latch that decides whether a run speaks.
//
// Split out from the watcher so the rule can be tested without a network, a phone number or a
// live site: a recovery is announced on the down-to-up transition, a failure on the
// up-to-down one, and nothing on a cycle where the state has not changed.
export const ALERT_AFTER = 2;

export function decideNext(state, { bad, now, throttleMs }) {
  const fails = Number(state?.fails || 0);
  const alerting = Boolean(state?.alerting);
  const lastAlertAt = Number(state?.lastAlertAt || 0);
  if (bad) {
    const nextFails = fails + 1;
    // lastAlertAt 0 means nothing has ever been said, so the floor must not swallow the first
    // episode: it exists to stop a flapping server, not to silence the first real failure.
    const throttled = lastAlertAt > 0 && now - lastAlertAt < throttleMs;
    // Already alerting: the episode has been announced, so further bad cycles stay quiet.
    if (nextFails < ALERT_AFTER || alerting || throttled) return { action: 'none', state: { fails: nextFails, alerting, lastAlertAt } };
    return { action: 'alert', state: { fails: nextFails, alerting: true, lastAlertAt: now } };
  }
  // Healthy: speak only if the last thing we said was a failure.
  if (alerting) return { action: 'recover', state: { fails: 0, alerting: false, lastAlertAt } };
  return { action: 'none', state: { fails: 0, alerting: false, lastAlertAt } };
}
