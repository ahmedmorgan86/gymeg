import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {unzipSync,strFromU8} from 'fflate';
for(const variant of ['support']){
 test(`Android ${variant} artifact matches source and denies unsafe WebView capabilities`,()=>{
  const release=JSON.parse(readFileSync(new URL(`../public/downloads/${variant}-android.json`,import.meta.url)));
  const bytes=readFileSync(new URL('../public'+release.url,import.meta.url));
  assert.equal(bytes.length,release.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),release.sha256);
  // The record names the commit the APK was built from, so the hashes are checked against that
  // commit rather than the working tree: a later source change must not turn this red.
  const at=(path)=>execFileSync('git',['show',`${release.sourceCommit}:android-${variant}/`+path],{cwd:new URL('..',import.meta.url).pathname,maxBuffer:64*1024*1024});
  for(const [path,hash] of Object.entries(release.sourceHashes))assert.equal(createHash('sha256').update(at(path)).digest('hex'),hash,path);
  const files=unzipSync(bytes);
  assert.ok(strFromU8(files['classes.dex']).includes(`com/gymos/${variant}/MainActivity`));
  assert.ok(!Object.keys(files).some(n=>/\.(jks|keystore|env|key)$/.test(n)));
  const java=readFileSync(new URL(`../android-${variant}/src/com/gymos/${variant}/MainActivity.java`,import.meta.url),'utf8');
  assert.ok(java.includes('handler.cancel()'));
  assert.ok(!java.includes('handler.proceed()'));
  assert.ok(!java.includes('addJavascriptInterface'));
  assert.ok(java.includes('setAllowFileAccess(false)'));
  assert.ok(java.includes('setAllowContentAccess(false)'));
  assert.ok(java.includes('if(!gesture)return false'));
  assert.ok(java.includes('request.hasGesture()'));
 });
}
test('Android member shell requires HTTPS, cancels SSL failures and exposes no JavaScript/file bridge',()=>{const java=readFileSync(new URL('../android/src/com/gymos/members/MainActivity.java',import.meta.url),'utf8'),manifest=readFileSync(new URL('../android/AndroidManifest.xml',import.meta.url),'utf8');assert.ok(java.includes('handler.cancel()'));assert.ok(!java.includes('handler.proceed()'));assert.ok(java.includes('setAllowFileAccess(false)'));assert.ok(java.includes('setAllowContentAccess(false)'));assert.ok(java.includes('setAcceptThirdPartyCookies(web,false)'));assert.ok(!java.includes('addJavascriptInterface'));assert.ok(manifest.includes('android:usesCleartextTraffic="false"'));assert.equal((manifest.match(/<uses-permission/g)??[]).length,1);assert.ok(manifest.includes('android.permission.INTERNET'));});
