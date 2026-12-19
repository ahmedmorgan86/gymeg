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
 * Range support is done here rather than left to a storage service: the route used to advertise
 * `Accept-Ranges: bytes` and then answer every range request with 200 and the whole 8.8 MB body,
 * no `Content-Range` and no `Content-Length`, so a player that seeks paid for the entire file and
 * the first press waited on a cold full download. A single `bytes=` range is honoured with a real
 * 206, and the file is read from disk with a real Content-Range.
 */
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {join} from 'node:path';

/** Where the default tracks live on the host. The repository carries them under assets/music and the
 *  deployment mounts that directory read-only, so a track is a local read with no third party in the
 *  path. A track that is not on disk is not a track: the storage bucket this used to fall back to
 *  belongs to a retired Supabase project, and reaching it for a missing file kept a dependency
 *  alive that nothing else needed and cost a network round trip to say 404. */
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

/**
 * The track as a local file, or null when it is not on disk so the caller can fall back. Range is
 * honoured with a real 206 and a Content-Range: a player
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

export async function GET(request: Request, ctx: {params: Promise<{file: string}>}) {
  const {file} = await ctx.params;
  if (!FILE.test(file)) return new Response(null, {status: 404});

  // Local disk first and only: the repository carries the tracks and the host mounts them, so a
  // track is a local read with no third party in the path.
  const local = await localFile(file, request.headers.get('range'));
  if (local) return local;

  const span = parseRange(request.headers.get('range'));
  if (span === 'unsatisfiable') {
    return new Response(null, {status: 416, headers: {'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store'}});
  }
  // Not on disk means not a track: nothing is fetched from anywhere, so a missing name costs one
  // local stat and answers 404 instead of a network round trip to a retired storage project.
  return new Response(null, {status: 404, headers: {'Cache-Control': 'no-store'}});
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
    // Not on disk: answer 404 below, with nothing fetched.
  }
  return new Response(null, {status: 404, headers: {'Cache-Control': 'no-store'}});
}
