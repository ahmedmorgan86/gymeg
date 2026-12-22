import {test} from 'node:test';
import assert from 'node:assert/strict';
import {windowsDownload,windowsReleaseInfo,windowsCurrent,windowsInstallerUrl,windowsPrevious,windowsVersion,windowsSourceVersion,windowsPreviousVersion,windowsInstallerName,windowsReleaseState} from '../app/lib/windows-release.ts';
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
 assert.equal(await windowsDownload(),windowsInstallerUrl);
 assert.ok(windowsPrevious.includes(`windows-${windowsPreviousVersion}`));
});
