import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {existsSync,readFileSync} from 'node:fs';import {apkManifestFacts,sourceManifestFacts} from './android-axml.mjs';import {mobileDownloadResponse} from '../app/lib/mobile-download.ts';import {androidAppVariants,supportApkFilename,supportApkUrl,supportApkVersion,supportInstallPath,managementApkFilename,managementApkUrl,managementApkVersion,managementInstallPath,membersApkFilename,membersApkUrl,membersApkVersion,membersInstallPath,resolveSupportApkUrl,resolveSupportInstallUrl,resolveManagementApkUrl,resolveManagementInstallUrl,resolveMembersApkUrl,resolveMembersInstallUrl} from '../app/lib/support-release.ts';
for(const web of ['/clubs','/member','/support-login'])test('QR routes safely by platform for '+web,()=>{for(const [ua,want] of [['Mozilla Android 15','/downloads/app.apk'],['Mozilla iPhone OS 18',web],['Mozilla iPad',web],['Desktop',web],['',web]]){const r=mobileDownloadResponse(new Request('https://pushtorq.vercel.app/mobile/member',{headers:{'user-agent':ua}}),'/downloads/app.apk',web);assert.equal(r.status,307);assert.equal(r.headers.get('location'),want);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('vary'),'User-Agent');}});

test('Pending original-key APK upgrade opens the working new-origin web app on Android',()=>{const r=mobileDownloadResponse(new Request('https://pushtorq.vercel.app/mobile/member',{headers:{'user-agent':'Android'}}),'/downloads/old.apk','/member',false);assert.equal(r.headers.get('location'),'/member');assert.match(r.headers.get('cache-control'),/no-store/);});

test('Platform support, management and members download metadata map to latest downloadable APKs and resolve deployment URLs dynamically',()=>{
 assert.equal(androidAppVariants.length,3);
 for(const variant of androidAppVariants){
  assert.match(variant.version,/^\d+\.\d+\.\d+$/);
  assert.equal(variant.url,`/downloads/${variant.filename}`);
  assert.equal(existsSync(new URL('../public'+variant.url,import.meta.url)),true,`Missing APK artifact for ${variant.id}: ${variant.url}`);
 }
 const managementRelease=JSON.parse(readFileSync(new URL('../public/downloads/gymeg-management-android.json',import.meta.url),'utf8'));
 assert.equal(managementRelease.requiresReinstallFromPreviousBrand,true);
 assert.equal(supportApkUrl,`/downloads/${supportApkFilename}`);
 assert.equal(managementApkUrl,`/downloads/${managementApkFilename}`);
 assert.equal(membersApkUrl,`/downloads/${membersApkFilename}`);
 assert.equal(resolveSupportApkUrl('https://deploy-preview.gymeg.example/platform'),`https://deploy-preview.gymeg.example${supportApkUrl}`);
 assert.equal(resolveSupportInstallUrl('https://deploy-preview.gymeg.example/platform'),`https://deploy-preview.gymeg.example${supportInstallPath}`);
 assert.equal(resolveManagementApkUrl('https://deploy-preview.gymeg.example/platform'),`https://deploy-preview.gymeg.example${managementApkUrl}`);
 assert.equal(resolveManagementInstallUrl('https://deploy-preview.gymeg.example/platform'),`https://deploy-preview.gymeg.example${managementInstallPath}`);
 assert.equal(resolveMembersApkUrl('https://deploy-preview.gymeg.example/platform'),`https://deploy-preview.gymeg.example${membersApkUrl}`);
 assert.equal(resolveMembersInstallUrl('https://deploy-preview.gymeg.example/platform'),`https://deploy-preview.gymeg.example${membersInstallPath}`);
});


// A release must never need a test edit. These assertions describe the chain every artifact
// has to satisfy instead of the version number it happens to carry today: the record the
// site serves, the file at the path that record names, the compiled manifest inside that
// file, and the source manifest the build came from all have to agree with each other. A
// correct new build passes untouched; a wrong or stale artifact still fails.
const releases=[{id:'support',record:'support-android.json',source:'android-support'},{id:'management',record:'gymeg-management-android.json',source:'mobile-android/management'},{id:'members',record:'gymeg-members-android.json',source:'mobile-android/members'}];
const readRecord=release=>JSON.parse(readFileSync(new URL(`../public/downloads/${release.record}`,import.meta.url),'utf8'));
for(const release of releases)test(`the ${release.id} APK served today is the artifact its record and its source manifest describe`,()=>{
 const record=readRecord(release);
 const bytes=readFileSync(new URL(`../public${record.url}`,import.meta.url));
 assert.equal(bytes.length,record.bytes,`${release.id}: the file at ${record.url} is not the size the record promises`);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),record.sha256,`${release.id}: the file at ${record.url} is not the artifact the record hashes`);
 const apk=apkManifestFacts(bytes);
 assert.equal(apk.package,record.package,`${release.id}: the APK installs a different package than the record says`);
 assert.equal(apk.versionName,record.version,`${release.id}: the APK declares ${apk.versionName}, the record says ${record.version}`);
 assert.equal(apk.versionCode,record.versionCode,`${release.id}: the APK declares versionCode ${apk.versionCode}, the record says ${record.versionCode}`);
 const source=sourceManifestFacts(readFileSync(new URL(`../${release.source}/AndroidManifest.xml`,import.meta.url),'utf8'));
 assert.deepEqual(source,{package:apk.package,versionName:apk.versionName,versionCode:apk.versionCode},`${release.id}: the built APK does not match the source manifest it was built from`);
});

test('the version and filename the site renders come from the same records the APKs are checked against',()=>{
 for(const release of releases){
  const record=readRecord(release);
  const variant=androidAppVariants.find(v=>v.id===release.id);
  assert.ok(variant,`${release.id}: the platform page has no variant for it`);
  assert.equal(variant.version,record.version,`${release.id}: the page would advertise a version the record does not serve`);
  assert.equal(variant.url,record.url,`${release.id}: the page would link a different file than the record names`);
  assert.equal(variant.url,`/downloads/${variant.filename}`,`${release.id}: the variant filename and url disagree`);
  assert.equal(existsSync(new URL(`../public${variant.url}`,import.meta.url)),true,`${release.id}: the file the page links is missing: ${variant.url}`);
 }
});
