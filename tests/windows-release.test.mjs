import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forgetPublishedWindowsRelease,windowsDownload,windowsReleaseInfo,windowsCurrent,windowsInstallerUrl,windowsPrevious,windowsVersion,windowsSourceVersion,windowsPreviousVersion,windowsInstallerName,windowsReleaseState,windowsServedUrl,windowsServedVersion} from '../app/lib/windows-release.ts';
import {windowsReleaseRecord as record} from '../app/lib/windows-release-record.ts';

// The published Windows build is asked of the release itself, with the record written at build time
// as the fallback. The tests below stub fetch, so nothing here depends on api.github.com answering.

test('the version label always matches the installer the download link serves',()=>{
 assert.equal(windowsVersion,windowsSourceVersion);
 assert.ok(windowsCurrent.endsWith(`/windows-${windowsVersion}/${windowsInstallerName(windowsVersion)}`));
 assert.ok(windowsCurrent.endsWith(`GymEG-Setup-${windowsVersion}.exe`));
 assert.ok(windowsPrevious.endsWith(`GymEG-Setup-${windowsPreviousVersion}.exe`));
 assert.notEqual(windowsVersion,windowsPreviousVersion);
});

test('the manifest is the release GitHub says is published, not a snapshot written at build time',async()=>{
 // 23 December 2026: the served version was a file written into the repository at build time, so two
 // origins answered two versions for the same URL. The release is the only thing that knows which
 // build is published, so it is asked directly, with the record kept as the fallback.
 const realFetch=globalThis.fetch;
 const digest='b'.repeat(64);
 const list=[
  {tag_name:'windows-1.1.35',published_at:'2026-12-21T12:58:20Z',assets:[{name:'GymEG-Setup-1.1.35.exe',size:56730321,digest:'sha256:'+'a'.repeat(64)}]},
  {tag_name:'windows-1.1.36',published_at:'2026-12-22T23:28:02Z',assets:[{name:'GymEG-Setup-1.1.36.exe',size:56736368,digest:'sha256:'+digest}]},
 ];
 globalThis.fetch=async()=>({ok:true,json:async()=>list});
 try{
  forgetPublishedWindowsRelease();
  const info=await windowsReleaseInfo();
  assert.ok(info,'a published release is a manifest');
  assert.equal(info.version,'1.1.36','the newest windows-* release wins, not the file in the repository');
  assert.equal(info.sha256,digest);
  assert.equal(info.size,56736368);
  assert.equal(info.url,'https://gymeg.com/downloads/windows/GymEG-Setup-1.1.36.exe','the app downloads from our own origin');
  // A release with no digest cannot be announced: the app verifies the SHA-256 before installing, so
  // announcing one would be a refused install with no explanation on screen.
  globalThis.fetch=async()=>({ok:true,json:async()=>([{tag_name:'windows-9.9.9',published_at:'2026-12-23T00:00:00Z',assets:[{name:'GymEG-Setup-9.9.9.exe',size:1}]}])});
  forgetPublishedWindowsRelease();
  const withoutDigest=await windowsReleaseInfo();
  assert.notEqual(withoutDigest?.version,'9.9.9','a release without a digest is not announced');
 }finally{
  globalThis.fetch=realFetch;
  forgetPublishedWindowsRelease();
 }
});

test('an incomplete record is refused rather than half rendered',()=>{
 const base={version:windowsSourceVersion,url:windowsInstallerUrl,sha256:'a'.repeat(64),size:73001580,publishedAt:'2026-12-16T01:28:54Z'};
 assert.equal(windowsReleaseState(windowsSourceVersion,base).kind,'published');
 for(const patch of [
  {sha256:''},
  {sha256:'not-a-digest'},
  {size:0},
  {size:-1},
  {publishedAt:''},
  {version:''},
 ])assert.equal(windowsReleaseState(windowsSourceVersion,{...base,...patch}).kind,'unknown',JSON.stringify(patch));
 // A repository version newer than the published record is a release in flight, which the page
 // says out loud instead of printing nothing.
 assert.equal(windowsReleaseState('9.9.9',base).kind,'pending');
});

test('when GitHub cannot be asked, the record is the fallback and the download still resolves',async()=>{
 const realFetch=globalThis.fetch;
 globalThis.fetch=async()=>{throw new Error('offline');};
 try{
  forgetPublishedWindowsRelease();
  const info=await windowsReleaseInfo();
  const expected=record.version===windowsSourceVersion?windowsSourceVersion:null;
  assert.equal(info?.version??null,expected,'offline falls back to the record written at build time');
  assert.equal(await windowsDownload(),info?windowsInstallerUrl:windowsPrevious,'and the download never becomes a 404');
  assert.ok(windowsPrevious.includes(`windows-${windowsPreviousVersion}`));
 }finally{
  globalThis.fetch=realFetch;
  forgetPublishedWindowsRelease();
 }
});

test('the download serves the published build while a bump is in flight, never a 404',()=>{
 // The installer route fetches this build from GitHub. While the new release does not exist yet,
 // asking for it answered 404 and the route passed the 404 to the visitor - a broken download for
 // every customer during the ten minutes after a merge, and for every pull request that bumps.
 const inFlight=record.version!==windowsSourceVersion;
 assert.equal(windowsServedVersion,inFlight?record.version:windowsSourceVersion);
 assert.ok(windowsServedUrl.endsWith(`/windows-${windowsServedVersion}/${windowsInstallerName(windowsServedVersion)}`));
 assert.ok(windowsServedUrl.endsWith(`GymEG-Setup-${windowsServedVersion}.exe`));
 assert.equal(windowsInstallerName(windowsServedVersion),`GymEG-Setup-${windowsServedVersion}.exe`);
});
