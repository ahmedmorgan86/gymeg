import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const host = readFileSync(new URL('../windows/MainWindow.xaml.cs', import.meta.url), 'utf8');
const helper = readFileSync(new URL('../windows/GoogleSignIn.cs', import.meta.url), 'utf8');

test('Google accounts pages stay inside the Windows app window so the OAuth state cookie survives', () => {
  assert.match(host, /GetLeftPart\(UriPartial\.Authority\)!=Site&&!GoogleSignIn\.IsHost\(uri\)/);
  assert.match(helper, /uri\.Scheme=="https"/);
  assert.match(helper, /\^accounts\\\.google\\\./);
});

test('Windows app opens on the sign-in screen', () => {
  assert.match(host, /core\.Navigate\(Site\+"\/sign-in"\);/);
  assert.doesNotMatch(host, /Navigate\(Site\);/);
  assert.match(host, /Browser\.CoreWebView2\.Navigate\(Site\+"\/sign-in"\)/);
});
