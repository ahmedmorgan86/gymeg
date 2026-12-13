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
  const memberAr = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
  const memberEn = await serveBundle(await bundle('member.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
  const signinAr = await serveBundle(await bundle('signin.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
  const signinEn = await serveBundle(await bundle('signin.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
  const pinAr = await serveBundle(await bundle('pin.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
  const pinEn = await serveBundle(await bundle('pin.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
  const dialogsAr = await serveBundle(await bundle('dialogs.tsx', {globalCss: true}), {lang: 'ar', dir: 'rtl'});
  const dialogsEn = await serveBundle(await bundle('dialogs.tsx', {globalCss: true}), {lang: 'en', dir: 'ltr'});
  mkdirSync('test-results', {recursive: true});
  writeFileSync('test-results/servers.json', JSON.stringify({rtl: rtl.url, ltr: ltr.url, memberAr: memberAr.url, memberEn: memberEn.url, signinAr: signinAr.url, signinEn: signinEn.url, pinAr: pinAr.url, pinEn: pinEn.url, dialogsAr: dialogsAr.url, dialogsEn: dialogsEn.url}));
  return async () => {
    await rtl.close();
    await ltr.close();
    await memberAr.close();
    await memberEn.close();
    await signinAr.close();
    await signinEn.close();
    await pinAr.close();
    await pinEn.close();
    await dialogsAr.close();
    await dialogsEn.close();
  };
}
