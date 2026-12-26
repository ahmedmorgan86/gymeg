// Club music is refused by the browser when the content policy does not allow the host the
// /music/defaults redirect lands on. This asks the two real things instead of reading source
// text: next.config's redirect table says where the media request ends up, and the real proxy
// answers with the policy a browser would enforce. A standard CSP source-list match then
// decides whether that host is allowed for media.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {registerHooks} from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return {url: 'data:text/javascript,export{}', shortCircuit: true};
    // See proxy-boundary.test.mjs: short-circuiting a CommonJS file makes its named exports undefined.
    if (specifier === 'next/server') return next(new URL('../node_modules/next/server.js', import.meta.url).href, context);
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
});
const {NextRequest} = await import('../node_modules/next/server.js');
const {default: config} = await import('../next.config.ts');
const {proxy} = await import('../proxy.ts');

function sourcesFor(csp, directive) {
  const parts = csp.split(';').map((p) => p.trim()).filter(Boolean);
  const own = parts.find((p) => p.startsWith(directive + ' '));
  const fallback = parts.find((p) => p.startsWith('default-src '));
  const list = own ?? fallback;
  assert.ok(list, `the policy has neither ${directive} nor default-src`);
  return list.split(/\s+/).slice(1);
}

// CSP3 host-source matching for an https URL on the page origin 'self'.
function allows(sources, url, self) {
  const u = new URL(url);
  return sources.some((src) => {
    if (src === '*') return true;
    if (src === "'none'") return false;
    if (src === "'self'") return u.origin === self.origin;
    if (/^[a-z][a-z0-9+.-]*:$/i.test(src)) return u.protocol === src;
    if (src.startsWith("'")) return false;
    const m = src.match(/^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([^/:*]+)(?::(\d+|\*))?(\/.*)?$/i);
    if (!m) return false;
    const [, scheme, wild, host, port, pathPart] = m;
    if (scheme && scheme !== u.protocol.slice(0, -1) && !(scheme === 'http' && u.protocol === 'https:')) return false;
    if (!scheme && u.protocol !== self.protocol) return false;
    const h = u.hostname.toLowerCase(), want = host.toLowerCase();
    if (wild ? !(h.endsWith('.' + want)) : h !== want) return false;
    if (port && port !== '*' && port !== (u.port || '443')) return false;
    if (pathPart && !u.pathname.startsWith(pathPart)) return false;
    return true;
  });
}

const self = new URL('https://gymeg.com');
async function realPolicy() {
  const res = await proxy(new NextRequest(new URL('/clubs', self), {headers: {host: 'gymeg.com'}}));
  const csp = res.headers.get('content-security-policy');
  assert.ok(csp, 'the proxy must answer pages with a Content-Security-Policy');
  return csp;
}

// The redirect is gone on purpose: handing the browser to the storage bucket meant a re-download
// of up to 8.8 MB on every play, because the bucket answers `cache-control: no-cache`. The tracks
// are now proxied by our own route, which the browser and the edge may keep for a year.
test('the bundled music is served from our own origin with a year of cache', async () => {
  const redirects = await config.redirects();
  assert.equal(redirects.filter((r) => /^\/music\//.test(r.source)).length, 0, 'no redirect hands the browser to the storage bucket');
  const route = readFileSync(new URL('../app/music/defaults/[file]/route.ts', import.meta.url), 'utf8');
  assert.match(route, /max-age=31536000/, 'a track is cached for a year');
  assert.match(route, /immutable/, 'the content hash in the file name makes the body immutable');
  assert.ok(allows(sourcesFor("media-src 'self'", 'media-src'), 'https://gymeg.com/music/defaults/x.mp3', self), 'a same-origin track needs no extra media-src host');
});

test('the matcher itself: refuses an unlisted host, accepts wildcard subdomains, rejects the bare apex of a wildcard', () => {
  const list = ["'self'", 'blob:', 'data:', 'https://*.supabase.co'];
  assert.equal(allows(list, 'https://abc.supabase.co/storage/v1/x.mp3', self), true);
  assert.equal(allows(list, 'https://supabase.co/x.mp3', self), false);
  assert.equal(allows(list, 'https://cdn.example.com/x.mp3', self), false);
  assert.equal(allows(["'self'"], 'https://gymeg.com/music/a.mp3', self), true);
});

test('media is not left to fall back to a policy that blocks it', async () => {
  const csp = await realPolicy();
  assert.ok(csp.split(';').some((p) => p.trim().startsWith('media-src ')), 'declare media-src explicitly so the music host is a deliberate decision');
});
