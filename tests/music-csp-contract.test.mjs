// Club music is refused by the browser when the content policy does not allow the host the
// /music/defaults redirect lands on. This asks the two real things instead of reading source
// text: next.config's redirect table says where the media request ends up, and the real proxy
// answers with the policy a browser would enforce. A standard CSP source-list match then
// decides whether that host is allowed for media.
import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return {url: 'data:text/javascript,export{}', shortCircuit: true};
    if (specifier === 'next/server') return {url: new URL('../node_modules/next/server.js', import.meta.url).href, shortCircuit: true};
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

test('every external host a music URL redirects to is allowed by media-src', async () => {
  const csp = await realPolicy();
  const media = sourcesFor(csp, 'media-src');
  const redirects = await config.redirects();
  const music = redirects.filter((r) => /^\/music\//.test(r.source));
  assert.ok(music.length > 0, 'expected the /music redirect to exist: if it was removed, delete this test with it');
  for (const r of music) {
    const dest = r.destination.replace(/:[a-z]+\*?/gi, 'x');
    if (!/^https?:\/\//.test(dest)) continue; // same-origin target: covered by 'self'
    assert.ok(allows(media, dest, self), `media-src (${media.join(' ')}) refuses ${new URL(dest).host}, the host ${r.source} redirects to: every default track fails to play`);
  }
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
