// One bundle and one pair of servers for the whole run, shared by every worker. Bundling
// per worker meant four esbuild passes and four multi-megabyte page loads per run, which is
// what made the grid too slow to sit in front of a merge.
import {mkdirSync, writeFileSync} from 'node:fs';
import {bundle} from './bundle.mjs';
import {serveBundle} from './serve.mjs';
import {ASSISTANT} from './define.mjs';

export default async function globalSetup() {
  const rtl = await serveBundle(await bundle('workspace.tsx', {define: ASSISTANT}), {lang: 'ar', dir: 'rtl'});
  const ltr = await serveBundle(await bundle('workspace.tsx', {define: ASSISTANT}), {lang: 'en', dir: 'ltr'});
  mkdirSync('test-results', {recursive: true});
  writeFileSync('test-results/servers.json', JSON.stringify({rtl: rtl.url, ltr: ltr.url}));
  return async () => {
    await rtl.close();
    await ltr.close();
  };
}
