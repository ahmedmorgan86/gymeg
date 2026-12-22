import {test} from 'node:test';
import assert from 'node:assert/strict';
import {windowsDownload,windowsReleaseInfo,windowsCurrent,windowsInstallerUrl,windowsPrevious,windowsVersion,windowsSourceVersion,windowsPreviousVersion,windowsInstallerName,windowsReleaseState,windowsServedUrl,windowsServedVersion} from '../app/lib/windows-release.ts';
import {windowsReleaseRecord as record} from '../app/lib/windows-release-record.ts';

// The published Windows build is resolved once, at build time, into windows-release-record.ts.
// Nothing here touches the network: these tests are about the record and the download the site
// serves, and tests/windows-release-record.test.mjs proves a render makes no fetch at all.

test('the version label always matches the installer the download link serves',()=>{
 assert.equal(windowsVersion,windowsSourceVersion);
 assert.ok(windowsCurrent.endsWith(`/windows-${windowsVersion}/${windowsInstallerName(windowsVersion)}`));
 assert.ok(windowsCurrent.endsWith(`GymEG-Setup-${windowsVersion}.exe`));
 assert.ok(windowsPrevious.endsWith(`GymEG-Setup-${windowsPreviousVersion}.exe`));
 assert.notEqual(windowsVersion,windowsPreviousVersion);
});

test('the release manifest carries the published installer version, URL, size and SHA-256',async()=>{
 const info=await windowsReleaseInfo();
 // 22 December: while a bump is in flight the repository builds a version that has no release yet.
 // The manifest then carries nothing at all - the page prints "on its way" - and it must never
 // carry the previous build under the new version's name.
 if(record.version!==windowsSourceVersion){
  assert.equal(info,null,'a build with no release yet has no manifest to print');
  assert.equal(windowsReleaseState().kind,'pending');
  return;
 }
 // The manifest's url is our own origin (it streams the asset), while the record it is derived
 // from is still the GitHub asset. 15 Dec 2026: delivery moved off github.com.
 assert.deepEqual(info,{
  version:record.version,
  url:windowsInstallerUrl,
  sha256:record.sha256,
  size:record.size,
  publishedAt:record.publishedAt,
 });
 assert.equal(info.version,windowsSourceVersion,'the record and the version this repository builds cannot disagree');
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

test('the download the site serves is the published installer, and the previous build stays the fallback link',async()=>{
 // While the bump is in flight the download falls back to the last published installer, which is
 // exactly the file a visitor should get: it exists, and it is the build the page calls "on its way".
 const inFlight=record.version!==windowsSourceVersion;
 assert.equal(await windowsDownload(),inFlight?windowsPrevious:windowsInstallerUrl);
 assert.ok(windowsPrevious.includes(`windows-${windowsPreviousVersion}`));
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
