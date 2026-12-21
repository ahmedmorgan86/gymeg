// A fetch that must time out, on browsers that may not have AbortSignal.any or AbortSignal.timeout.
//
// Both are recent: AbortSignal.timeout landed in Chrome 103 and AbortSignal.any in 116. A member
// phone with an older Android WebView has neither, so the call throws a TypeError before the request
// is even made, the catch runs, and the member is told to check an internet connection that is fine.
// So detect, and fall back to a controller and a timer, which every WebView has.
export type AbortGuard = { signal: AbortSignal; release(): void };

type SignalStatics = {
  any?: (signals: AbortSignal[]) => AbortSignal;
  timeout?: (ms: number) => AbortSignal;
};

export function abortGuard(ms: number, outer?: AbortSignal | null): AbortGuard {
  const statics = AbortSignal as unknown as SignalStatics;
  if (typeof statics.any === 'function' && typeof statics.timeout === 'function') {
    return { signal: outer ? statics.any([outer, statics.timeout(ms)]) : statics.timeout(ms), release() {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const onAbort = () => controller.abort();
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener('abort', onAbort);
  }
  let released = false;
  return {
    signal: controller.signal,
    release() {
      if (released) return;
      released = true;
      clearTimeout(timer);
      outer?.removeEventListener('abort', onAbort);
    },
  };
}
