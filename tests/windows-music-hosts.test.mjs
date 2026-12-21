import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The desktop shell only opens a provider window for a host on its own list. The page offers twenty
// platforms; when the shell knew eight of them, the other twelve did nothing at all while the page
// said the provider had opened. This holds the two lists together so the same drift cannot come back.

const shell = readFileSync(new URL('../windows/MusicWindow.cs', import.meta.url), 'utf8');
const web = readFileSync(new URL('../app/lib/music.ts', import.meta.url), 'utf8');

function shellHosts() {
  const block = shell.match(/Hosts=new\(StringComparer\.OrdinalIgnoreCase\)\{([\s\S]*?)\};/);
  assert.ok(block, 'MusicNavigation.Hosts must exist');
  return new Set([...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1].toLowerCase()));
}

// Every host literal in music.ts, normalised the way musicLink() normalises it before it hands a URL
// to the shell (the shell only ever sees clean.href).
function webHosts() {
  const literals = [...web.matchAll(/'([a-z0-9][a-z0-9.-]*\.[a-z]{2,})'/g)].map((m) => m[1].toLowerCase());
  const normalise = (host) => {
    if (host.includes('anghami')) return 'play.anghami.com';
    if (host.includes('apple')) return 'music.apple.com';
    if (host.includes('deezer')) return 'www.deezer.com';
    if (host.includes('tidal')) return 'listen.tidal.com';
    return host;
  };
  return new Set(literals.map(normalise));
}

test('every provider host the music page can send is one the shell will open', () => {
  const allowed = shellHosts();
  const missing = [...webHosts()].filter((host) => !allowed.has(host)).sort();
  assert.deepEqual(missing, [], 'these hosts would be dropped silently by the shell');
});

test('the shell still opens the providers it opened before the list was widened', () => {
  const allowed = shellHosts();
  for (const host of ['open.spotify.com', 'play.anghami.com', 'music.youtube.com', 'www.youtube.com',
    'soundcloud.com', 'music.apple.com', 'www.deezer.com', 'listen.tidal.com']) {
    assert.ok(allowed.has(host), `${host} must stay allowed`);
  }
});
