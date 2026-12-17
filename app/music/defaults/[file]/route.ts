/**
 * The default training-music tracks, served from our own origin instead of handing the browser
 * straight to the storage bucket.
 *
 * They used to be a redirect in next.config.ts to the public Supabase bucket. That bucket answers
 * `cache-control: no-cache`, and the redirect itself was `no-store`, so every play of a track
 * re-downloaded up to 8.8 MB from Supabase: twelve tracks, 69.9 MB, and one of the largest single
 * sources of the egress that put the organisation over its quota.
 *
 * The file names carry the content hash (gymeg-training-01-bc0f30f8d7.mp3), so a body that is
 * fetched once can be cached for a year, immutably, at the browser and at the edge. Supabase then
 * sees one request per file per edge region instead of one per play.
 *
 * Range support is done here rather than left to the upstream: the route used to advertise
 * `Accept-Ranges: bytes` and then answer every range request with 200 and the whole 8.8 MB body,
 * no `Content-Range` and no `Content-Length`, so a player that seeks paid for the entire file and
 * the first press waited on a cold full download. A single `bytes=` range is honoured with a real
 * 206, and when the upstream ignores the range the body is sliced here instead.
 */
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {join} from 'node:path';

const UPSTREAM =
  'https://aynycpumwcopbnkbkqhr.supabase.co/storage/v1/object/public/gymeg-assets/music/defaults';
/** Where the default tracks live on the host. The repository carries them under assets/music and the
 *  deployment mounts that directory read-only, so a track is a local read with no third party in the
 *  path. The bucket stays only as the fallback for a file that is not on disk. */
const MUSIC_DIR = process.env.GYMEG_MUSIC_DIR || '/app/assets/music';
const FILE = /^[a-z0-9][a-z0-9-]{0,80}\.mp3$/;
const CACHE = 'public, max-age=31536000, s-maxage=31536000, immutable';

type Span = {start: number; end: number | null};

/** A single `bytes=` range, or null when the header is absent or asks for something we cannot serve. */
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

/** The bytes to send for this span, resolved against the real size of the object. */
function resolve(span: Span, size: number): {start: number; end: number} | null {
  const start = span.start < 0 ? Math.max(0, size + span.start) : span.start;
  const end = span.end === null ? size - 1 : Math.min(span.end, size - 1);
  if (start >= size || start > end) return null;
  return {start, end};
}

/** Reads exactly the wanted bytes out of a full-body stream, dropping everything before the range. */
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

/**
 * The track as a local file, or null when it is not on disk so the caller can fall back. Range is
 * honoured with a real 206 and a Content-Range, the same contract the upstream path keeps: a player
 * that seeks must never pay for the whole file. A missing file is not an error here - the fallback
 * decides what to say - and a range past the end is a 416, not a 200.
 */
async function localFile(file: string, rangeHeader: string | null): Promise<Response | null> {
  const path = join(MUSIC_DIR, file);
  let size: number;
  try {
    const info = await stat(path);
    if (!info.isFile()) return null;
    size = info.size;
  } catch {
    return null;
  }
  const base: Record<string, string> = {
    'Content-Type': 'audio/mpeg',
    'Cache-Control': CACHE,
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  const span = parseRange(rangeHeader);
  if (span === 'unsatisfiable') {
    return new Response(null, {status: 416, headers: {...base, 'Cache-Control': 'no-store', 'Content-Range': `bytes */${size}`}});
  }
  if (!span) {
    return new Response(createReadStream(path) as unknown as ReadableStream, {status: 200, headers: {...base, 'Content-Length': String(size)}});
  }
  const window = resolve(span, size);
  if (!window) {
    return new Response(null, {status: 416, headers: {...base, 'Cache-Control': 'no-store', 'Content-Range': `bytes */${size}`}});
  }
  return new Response(createReadStream(path, {start: window.start, end: window.end}) as unknown as ReadableStream, {
    status: 206,
    headers: {
      ...base,
      'Content-Range': `bytes ${window.start}-${window.end}/${size}`,
      'Content-Length': String(window.end - window.start + 1),
    },
  });
}

async function upstreamFetch(file: string, range: string | null): Promise<Response> {
  return fetch(`${UPSTREAM}/${file}`, {
    headers: range ? {range, 'accept-encoding': 'identity'} : {'accept-encoding': 'identity'},
    cache: 'no-store',
  });
}

/** The storage API answers a missing object with HTTP 400 carrying `statusCode: 404` in the body, so
 *  the status line alone cannot tell "this track does not exist" from "the bucket is unhappy". A
 *  missing track is a 404 the player stops retrying; a forbidden or failing bucket stays a 503. */
async function upstreamMissing(response: Response): Promise<boolean> {
  if (response.status === 404) return true;
  if (response.status !== 400) return false;
  try {
    const body = await response.json() as {statusCode?: number | string; error?: string} | null;
    return String(body?.statusCode ?? '') === '404' || body?.error === 'not_found';
  } catch {
    return false;
  }
}

/** HEAD carries no body, so a 400 there is ambiguous: one ranged GET reads the body that decides it. */
async function headUpstreamMissing(file: string): Promise<boolean> {
  try {
    const probe = await fetch(`${UPSTREAM}/${file}`, {headers: {range: 'bytes=0-0'}, cache: 'no-store'});
    const missing = await upstreamMissing(probe);
    if (!probe.bodyUsed) await probe.body?.cancel().catch(() => {});
    return missing;
  } catch {
    return false;
  }
}

export async function GET(request: Request, ctx: {params: Promise<{file: string}>}) {
  const {file} = await ctx.params;
  if (!FILE.test(file)) return new Response(null, {status: 404});

  // Local disk first: the repository carries the tracks and the host mounts them, so playback does
  // not depend on the storage project. A file that is not on disk falls through to the bucket.
  const local = await localFile(file, request.headers.get('range'));
  if (local) return local;

  const span = parseRange(request.headers.get('range'));
  if (span === 'unsatisfiable') {
    return new Response(null, {status: 416, headers: {'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store'}});
  }

  let upstream: Response;
  try {
    upstream = await upstreamFetch(file, span ? request.headers.get('range') : null);
  } catch {
    return new Response(null, {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
  if (!upstream.ok && upstream.status !== 206) {
    const missing = await upstreamMissing(upstream);
    return new Response(null, {status: missing ? 404 : 503, headers: {'Cache-Control': 'no-store'}});
  }

  const base: Record<string, string> = {
    'Content-Type': 'audio/mpeg',
    'Cache-Control': CACHE,
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };

  // No range asked for: hand over the whole body, with its length so the player knows the size
  // before it starts and can seek inside it.
  if (!span) {
    const length = upstream.headers.get('content-length');
    const headers = length ? {...base, 'Content-Length': length} : base;
    return new Response(upstream.body, {status: 200, headers});
  }

  // The upstream honoured the range itself: pass the 206 through, and make sure the two headers a
  // player actually needs are present even if the upstream left them out.
  if (upstream.status === 206) {
    const contentRange = upstream.headers.get('content-range');
    const headers: Record<string, string> = {...base};
    if (contentRange) headers['Content-Range'] = contentRange;
    const length = upstream.headers.get('content-length');
    if (length) headers['Content-Length'] = length;
    const etag = upstream.headers.get('etag');
    if (etag) headers['ETag'] = etag;
    return new Response(upstream.body, {status: 206, headers});
  }

  // The upstream ignored the range and sent the whole object. Slice it here so the player still
  // gets a real 206: it reads only up to the end of the range, never the whole file.
  const total = Number(upstream.headers.get('content-length'));
  if (!Number.isSafeInteger(total) || total <= 0 || !upstream.body) {
    return new Response(upstream.body, {status: 200, headers: base});
  }
  const window = resolve(span, total);
  if (!window) {
    void upstream.body.cancel();
    return new Response(null, {
      status: 416,
      headers: {'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${total}`, 'Cache-Control': 'no-store'},
    });
  }
  const length = window.end - window.start + 1;
  return new Response(slice(upstream.body, window.start, length), {
    status: 206,
    headers: {
      ...base,
      'Content-Range': `bytes ${window.start}-${window.end}/${total}`,
      'Content-Length': String(length),
    },
  });
}

/** HEAD answers with the size and range support, without a body: players ask before they seek. */
export async function HEAD(_request: Request, ctx: {params: Promise<{file: string}>}) {
  const {file} = await ctx.params;
  if (!FILE.test(file)) return new Response(null, {status: 404});
  // A player asks for the size before it seeks, so the same local-first rule applies here.
  try {
    const info = await stat(join(MUSIC_DIR, file));
    if (info.isFile()) {
      return new Response(null, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': CACHE,
          'X-Content-Type-Options': 'nosniff',
          'Accept-Ranges': 'bytes',
          'Content-Length': String(info.size),
        },
      });
    }
  } catch {
    // Not on disk: the bucket answers below.
  }
  let upstream: Response;
  try {
    upstream = await fetch(`${UPSTREAM}/${file}`, {method: 'HEAD', cache: 'no-store'});
  } catch {
    return new Response(null, {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
  if (!upstream.ok) {
    const missing = await upstreamMissing(upstream) || (upstream.status === 400 && await headUpstreamMissing(file));
    return new Response(null, {status: missing ? 404 : 503, headers: {'Cache-Control': 'no-store'}});
  }
  const headers: Record<string, string> = {
    'Content-Type': 'audio/mpeg',
    'Cache-Control': CACHE,
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  const length = upstream.headers.get('content-length');
  if (length) headers['Content-Length'] = length;
  const etag = upstream.headers.get('etag');
  if (etag) headers['ETag'] = etag;
  return new Response(null, {status: 200, headers});
}
