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
 */
const UPSTREAM =
  'https://aynycpumwcopbnkbkqhr.supabase.co/storage/v1/object/public/gymeg-assets/music/defaults';
const FILE = /^[a-z0-9][a-z0-9-]{0,80}\.mp3$/;
const CACHE = 'public, max-age=31536000, s-maxage=31536000, immutable';

export async function GET(request: Request, ctx: {params: Promise<{file: string}>}) {
  const {file} = await ctx.params;
  if (!FILE.test(file)) return new Response(null, {status: 404});
  const range = request.headers.get('range');
  let upstream: Response;
  try {
    upstream = await fetch(`${UPSTREAM}/${file}`, {
      headers: range ? {range} : {},
      cache: 'no-store',
    });
  } catch {
    return new Response(null, {status: 503, headers: {'Cache-Control': 'no-store'}});
  }
  if (!upstream.ok && upstream.status !== 206) {
    return new Response(null, {status: upstream.status === 404 ? 404 : 503, headers: {'Cache-Control': 'no-store'}});
  }
  const headers: Record<string, string> = {
    'Content-Type': 'audio/mpeg',
    'Cache-Control': CACHE,
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  for (const name of ['content-length', 'content-range', 'etag']) {
    const value = upstream.headers.get(name);
    if (!value) continue;
    headers[name === 'etag' ? 'ETag' : name === 'content-length' ? 'Content-Length' : 'Content-Range'] = value;
  }
  return new Response(upstream.body, {status: upstream.status === 206 ? 206 : 200, headers});
}
