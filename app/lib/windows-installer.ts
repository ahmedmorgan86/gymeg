/**
 * The Windows installer, served from our own origin.
 *
 * The download card used to redirect the browser to the GitHub release asset, and the in-app
 * updater downloaded straight from it, so a customer's machine had to be able to reach
 * github.com. When it could not, the app's download failed silently before any bytes arrived and
 * the update looked like it simply did nothing. The bytes now come through here: the asset is
 * fetched from the canonical GitHub release server-side and passed on, so the only host a customer
 * machine has to reach is gymeg.com. The GitHub release stays the store and the source of truth for
 * the version, the size and the SHA-256, and the manifest still carries that hash.
 *
 * Range is honoured here for the same reason the music route honours it: a resumed download needs a
 * real 206 with Content-Range and Content-Length, not a 200 with the whole 56 MB body. A whole-file
 * request is buffered up to a cap so the response can carry a real Content-Length, which Next drops
 * on a streamed body and which the desktop updater reads for its progress percentage.
 */
import {windowsInstallerName, windowsServedUrl, windowsServedVersion} from './windows-release';

// The served build, not the built one: while a bump is in flight the new release has no asset yet,
// and asking GitHub for it answers 404 - which this route used to pass straight to the visitor.
const FILE_NAME = windowsInstallerName(windowsServedVersion);
const CACHE = 'public, max-age=300, s-maxage=3600';
/** Up to this size a 200 body is buffered so the response can carry a real Content-Length.
 *  Above it the body streams and the header is left to the manifest's size field. */
const BUFFER_LIMIT = 120 * 1024 * 1024;

type Span = {start: number; end: number | null};

function parseRange(header: string | null): Span | 'unsatisfiable' | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return 'unsatisfiable';
  if (rawStart === '') {
    const suffix = Number(rawEnd);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return 'unsatisfiable';
    return {start: -suffix, end: null};
  }
  const start = Number(rawStart);
  const end = rawEnd === '' ? null : Number(rawEnd);
  if (!Number.isSafeInteger(start) || start < 0) return 'unsatisfiable';
  if (end !== null && (!Number.isSafeInteger(end) || end < start)) return 'unsatisfiable';
  return {start, end};
}

function resolve(span: Span, size: number): {start: number; end: number} | null {
  const start = span.start < 0 ? Math.max(0, size + span.start) : span.start;
  const end = span.end === null ? size - 1 : Math.min(span.end, size - 1);
  if (start >= size || start > end) return null;
  return {start, end};
}

function slice(stream: ReadableStream<Uint8Array>, start: number, length: number): ReadableStream<Uint8Array> {
  const reader = stream.getReader();
  let skipped = 0;
  let sent = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (sent < length) {
        const {done, value} = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        let chunk = value;
        if (skipped < start) {
          const drop = Math.min(start - skipped, chunk.byteLength);
          skipped += drop;
          if (drop === chunk.byteLength) continue;
          chunk = chunk.subarray(drop);
        }
        if (sent + chunk.byteLength > length) chunk = chunk.subarray(0, length - sent);
        sent += chunk.byteLength;
        controller.enqueue(chunk);
        return;
      }
      controller.close();
    },
    cancel() {
      void reader.cancel();
    },
  });
}

function baseHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${FILE_NAME}"`,
    'Cache-Control': CACHE,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  };
}

/** The installer response for a GET, with Range honoured. */
export async function installerResponse(request: Request): Promise<Response> {
  const span = parseRange(request.headers.get('range'));
  if (span === 'unsatisfiable') {
    return new Response(null, {status: 416, headers: {...baseHeaders(), 'Cache-Control': 'no-store'}});
  }
  let upstream: Response;
  try {
    upstream = await fetch(windowsServedUrl, {
      headers: span ? {range: request.headers.get('range')!, 'accept-encoding': 'identity'} : {'accept-encoding': 'identity'},
      cache: 'no-store',
      redirect: 'follow',
    });
  } catch {
    return new Response(null, {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
  if (!upstream.ok && upstream.status !== 206) {
    return new Response(null, {status: upstream.status === 404 ? 404 : 502, headers: {'Cache-Control': 'no-store'}});
  }

  if (!span) {
    const length = Number(upstream.headers.get('content-length'));
    // Next drops Content-Length on a streamed body, and the desktop updater reads that header for
    // its progress percentage, so a whole-file request is buffered (capped) and sent with an exact
    // length. A range request below always streams: a resumed download must never pull the file
    // into the process.
    if (Number.isSafeInteger(length) && length > 0 && length <= BUFFER_LIMIT && upstream.body) {
      const bytes = new Uint8Array(await upstream.arrayBuffer());
      return new Response(bytes, {status: 200, headers: {...baseHeaders(), 'Content-Length': String(bytes.byteLength)}});
    }
    const headers = {...baseHeaders()};
    if (Number.isSafeInteger(length) && length > 0) headers['Content-Length'] = String(length);
    return new Response(upstream.body, {status: 200, headers});
  }

  if (upstream.status === 206) {
    const headers: Record<string, string> = {...baseHeaders()};
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) headers['Content-Range'] = contentRange;
    const length = upstream.headers.get('content-length');
    if (length) headers['Content-Length'] = length;
    return new Response(upstream.body, {status: 206, headers});
  }

  // The asset host answered with the whole file: slice it here so a resuming client still gets 206.
  const total = Number(upstream.headers.get('content-length'));
  if (!Number.isSafeInteger(total) || total <= 0 || !upstream.body) {
    return new Response(upstream.body, {status: 200, headers: baseHeaders()});
  }
  const window = resolve(span, total);
  if (!window) {
    void upstream.body.cancel();
    return new Response(null, {
      status: 416,
      headers: {...baseHeaders(), 'Cache-Control': 'no-store', 'Content-Range': `bytes */${total}`},
    });
  }
  const length = window.end - window.start + 1;
  return new Response(slice(upstream.body, window.start, length), {
    status: 206,
    headers: {
      ...baseHeaders(),
      'Content-Range': `bytes ${window.start}-${window.end}/${total}`,
      'Content-Length': String(length),
    },
  });
}

/** The installer response for a HEAD: the size and range support, without a body. */
export async function installerHead(): Promise<Response> {
  let upstream: Response;
  try {
    upstream = await fetch(windowsServedUrl, {method: 'HEAD', cache: 'no-store', redirect: 'follow'});
  } catch {
    return new Response(null, {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
  if (!upstream.ok) {
    return new Response(null, {status: upstream.status === 404 ? 404 : 502, headers: {'Cache-Control': 'no-store'}});
  }
  const headers = {...baseHeaders()};
  const length = upstream.headers.get('content-length');
  if (length) headers['Content-Length'] = length;
  return new Response(null, {status: 200, headers});
}

/** The name the served installer carries, so a route can refuse any other. */
export const installerFileName = FILE_NAME;
