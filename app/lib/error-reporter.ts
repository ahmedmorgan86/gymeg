/**
 * The client half of the error board: only uncaught failures, at most a handful per
 * session, sent once each. It runs in the browser, so it is mounted from the root
 * layout and therefore covers the web app, the Android shells and the Windows shell,
 * which all load the same site.
 *
 * Nothing here decides what a "screen" or a "build" is beyond what it can see: the
 * path, and the language the document is in. The build comes from the server, so a
 * reporter on an old cached page still files against the build that served it.
 */
import {isBuildFailure,reloadIfBuildChanged} from './build-guard';

const MAX_PER_SESSION = 5;

type Reason = { message?: string; stack?: string } | string | undefined;

const text = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]+/g, ' ').trim().slice(0, max);

// A failure that code catches on purpose is still a failure the board should see. installErrorReporter
// owns the dedupe and the per-session cap, so caught failures go through the same sink instead of
// being sent twice or not at all.
let sink: ((kind: 'error' | 'rejection', message: unknown, stack: unknown) => void) | null = null;

export function reportClientError(message: unknown, stack?: unknown) {
  sink?.('error', message, stack);
}

export function installErrorReporter(options:{clientBuild?:string} = {}): () => void {
  if (typeof window === 'undefined') return () => {};
  // The build that served this document. It travels with every failure because the board
  // stamps the build the *server* is on when the report arrives: for a tab served by an
  // older build that is the newer one, which is the opposite of what a reader needs to tell
  // a stale tab from a broken build (22 December 2026, React #419 with nothing to read).
  const clientBuild = String(options.clientBuild ?? '');
  const sent = new Set<string>();
  let count = 0;

  const report = (kind: 'error' | 'rejection', message: unknown, stack: unknown) => {
    if (count >= MAX_PER_SESSION) return;
    const body = text(message, 300);
    if (!body) return;
    const key = kind + '\u0000' + body;
    if (sent.has(key)) return; // the same failure in a loop is one failure
    // The head beacon may have sent this one before this bundle existed; it is the same failure
    // and the board should count it once.
    try {
      const boot = (window as unknown as { __gymegBoot?: { sent?: string[] } }).__gymegBoot;
      if (boot?.sent?.includes(key)) return;
    } catch {
      /* no beacon on this document */
    }
    sent.add(key);
    count += 1;
    const context = `${clientBuild ? `clientBuild=${clientBuild}` : 'clientBuild=unknown'} path=${text(window.location.pathname, 120)}`;
    const payload = JSON.stringify({
      screen: text(window.location.pathname, 120),
      message: body,
      stack: text(`${context}\n${String(stack ?? '')}`, 2000),
      kind,
      lang: document.documentElement.lang === 'en' ? 'en' : 'ar',
    });
    try {
      void fetch('/api/errors', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      }).catch(() => {});
    } catch {
      /* a reporter that throws is worse than no reporter */
    }
    // A failure a changed build produces is not left to the visitor: if the server answers
    // with a different build, this tab loads that one once. A build that matches, or an
    // unreadable answer, reloads nothing - see build-guard.
    if (isBuildFailure(body)) void reloadIfBuildChanged(clientBuild);
  };

  sink = report;

  const onError = (event: ErrorEvent) => {
    const file = String(event?.filename ?? '');
    // A browser extension's failure is not this app's failure.
    if (file.startsWith('chrome-extension://') || file.startsWith('moz-extension://') || file.startsWith('safari-extension://')) return;
    const error = event?.error as { message?: string; stack?: string } | undefined;
    report('error', error?.message || event?.message, error?.stack);
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason: Reason = event?.reason as Reason;
    if (typeof reason === 'string') report('rejection', reason, '');
    else report('rejection', reason?.message, reason?.stack);
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
