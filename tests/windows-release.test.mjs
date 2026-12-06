import {test} from 'node:test';
import assert from 'node:assert/strict';
import {windowsDownload,windowsReleaseInfo,windowsCurrent,windowsPrevious,windowsVersion,windowsSourceVersion,windowsPreviousVersion,windowsInstallerName} from '../app/lib/windows-release.ts';
const digest='a'.repeat(64);
const release=(overrides={})=>({draft:false,tag_name:`windows-${windowsSourceVersion}`,assets:[{name:windowsInstallerName(windowsSourceVersion),state:'uploaded',size:73001580,digest:`sha256:${digest}`,browser_download_url:windowsCurrent}],...overrides});
test('the version label always matches the installer the download link serves',()=>{
 assert.equal(windowsVersion,windowsSourceVersion);
 assert.ok(windowsCurrent.endsWith(`/windows-${windowsVersion}/${windowsInstallerName(windowsVersion)}`));
 assert.ok(windowsCurrent.endsWith(`GymEG-Setup-${windowsVersion}.exe`));
 assert.ok(windowsPrevious.endsWith(`GymEG-Windows-x64-${windowsPreviousVersion}.exe`));
 assert.notEqual(windowsVersion,windowsPreviousVersion);
});
test('the release manifest carries the published installer version, URL, size and SHA-256',async()=>{
 const info=await windowsReleaseInfo(async()=>Response.json(release()));
 assert.deepEqual(info,{version:windowsSourceVersion,url:windowsCurrent,sha256:digest,size:73001580});
});
test('the manifest is refused when the release, the asset or its digest is incomplete',async()=>{
 const cases=[
  async()=>new Response('',{status:404}),
  async()=>new Response('',{status:500}),
  async()=>{throw Error('network');},
  async()=>new Response('not JSON'),
  async()=>Response.json(release({draft:true})),
  async()=>Response.json(release({tag_name:'windows-0.0.1'})),
  async()=>Response.json(release({assets:[]})),
  async()=>Response.json(release({assets:[{name:windowsInstallerName(windowsSourceVersion),state:'uploaded',size:73001580,browser_download_url:windowsCurrent}]})),
  async()=>Response.json(release({assets:[{name:windowsInstallerName(windowsSourceVersion),state:'uploaded',size:0,digest:`sha256:${digest}`,browser_download_url:windowsCurrent}]})),
  async()=>Response.json(release({assets:[{name:`GymEG-Windows-x64-${windowsSourceVersion}.exe`,state:'uploaded',size:73001580,digest:`sha256:${digest}`,browser_download_url:windowsCurrent}]})),
 ];
 for(const fn of cases)assert.equal(await windowsReleaseInfo(fn),null);
});
test('Draft, missing or unreachable Windows release keeps the last known public download',async()=>{
 for(const fn of [async()=>new Response('',{status:404}),async()=>new Response('',{status:500}),async()=>{throw Error('network');},async()=>new Response('not JSON')])assert.equal(await windowsDownload(fn),windowsPrevious);
 assert.equal(await windowsDownload(async()=>Response.json(release())),windowsCurrent);
});
