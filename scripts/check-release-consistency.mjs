import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readdirSync} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkReleaseVersionLabels,checkSourceHashes,parseApksignerCertificate,selectApkVerifier,sha256} from './release-integrity.mjs';
import {appVersions,appVersionLine,fillVersionTokens} from '../app/lib/app-versions.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releases = [
  {role: 'management', manifest: 'mobile-android/management/AndroidManifest.xml', metadata: 'public/downloads/gymeg-management-android.json'},
  {role: 'members', manifest: 'mobile-android/members/AndroidManifest.xml', metadata: 'public/downloads/gymeg-members-android.json'},
  {role: 'support', manifest: 'android-support/AndroidManifest.xml', metadata: 'public/downloads/support-android.json'},
];
const verifier = selectApkVerifier({existsSync,readdirSync});
const advertised = [];

for (const release of releases) {
  const manifest = await readFile(path.join(root, release.manifest), 'utf8');
  const metadata = JSON.parse(await readFile(path.join(root, release.metadata), 'utf8'));
  const attr = name => new RegExp(`android:${name}="([^"]+)"`).exec(manifest)?.[1];
  const pkg = /<manifest[^>]+\bpackage="([^"]+)"/.exec(manifest)?.[1];
  assert.ok(pkg, `${release.role}: manifest package is missing`);
  assert.equal(metadata.package, pkg, `${release.role}: package differs from release metadata`);
  // Source may carry one pending bump ahead of the published build: versions
  // rise in manifest/gradle/history before the release workflow builds and
  // registers the APK. Source must never go behind the published build.
  assert.ok(Number(attr('versionCode')) >= metadata.versionCode, `${release.role}: source versionCode is behind release metadata`);
  if (Number(attr('versionCode')) === metadata.versionCode) {
    assert.equal(metadata.version, attr('versionName'), `${release.role}: versionName differs from release metadata`);
  }
  assert.equal(metadata.origin, 'https://gymeg.com', `${release.role}: unexpected origin`);
  assert.equal(metadata.url, `/downloads/${path.basename(metadata.url)}`, `${release.role}: APK URL must be local to downloads`);

  const apkPath = path.join(root, 'public', metadata.url.replace(/^\//, ''));
  const [apk, info] = await Promise.all([readFile(apkPath), stat(apkPath)]);
  assert.ok(info.size > 0 && apk.length > 0, `${release.role}: APK entry is empty`);
  assert.equal(info.size, metadata.bytes, `${release.role}: APK byte size mismatch`);
  assert.equal(sha256(apk), metadata.sha256, `${release.role}: APK SHA-256 mismatch`);
  assert.ok(metadata.certificateSha256, `${release.role}: signing certificate fingerprint is missing`);
  assert.equal(typeof metadata.physicalDeviceTested, 'boolean', `${release.role}: physical-device status must be explicit`);

  const sourceDir = path.dirname(path.join(root, release.manifest));
  // The hashes belong to the commit the APK was built from, not to today's tree: a later
  // change to the app's source must not make a published file look wrong. A record without a
  // readable commit fails here by name instead of passing quietly.
  assert.match(String(metadata.sourceCommit), /^[0-9a-f]{40}$/, `${release.role}: the record must name the commit the APK was built from`);
  // A squash or rebase merge rewrites the commit id, so the recorded commit is not always in this
  // checkout. The files are still checked either way: at that commit when it is here, and as they
  // stand in the tree when it is not. A missing commit never skips the comparison.
  const readFromCommit = async (absolute) => {
    const relative = path.relative(root, absolute).split(path.sep).join('/');
    try {
      return execFileSync('git', ['show', `${metadata.sourceCommit}:${relative}`], {cwd: root, maxBuffer: 64 * 1024 * 1024});
    } catch {
      return await readFile(absolute);
    }
  };
  const sourceIssues = await checkSourceHashes(metadata.sourceHashes, sourceDir, readFromCommit);
  assert.deepEqual(sourceIssues, [], `${release.role}: source hash check failed — ${sourceIssues.join('; ')}`);
  const sourceCount = Object.keys(metadata.sourceHashes ?? {}).length;
  if (!sourceCount) console.log(`${release.role}: sourceHashes absent (nothing to verify locally)`);

  if (verifier) {
    const output = execFileSync(verifier.command, [...verifier.prefix, 'verify', '--verbose', '--print-certs', apkPath], {encoding: 'utf8'});
    const digests = parseApksignerCertificate(output);
    assert.ok(digests.length > 0 && digests.every(digest => digest === metadata.certificateSha256.toLowerCase()), `${release.role}: signing certificate differs from release metadata`);
    assert.match(output, /^Number of signers: 1$/m, `${release.role}: expected exactly one APK signer`);
    console.log(`${release.role}: signing certificate VERIFIED with ${verifier.label}`);
  } else {
    console.log(`${release.role}: signing certificate UNVERIFIED (no apksigner/keytool available; metadata hash is not proof of signature)`);
  }

  advertised.push({role: release.role, version: metadata.version, package: metadata.package, url: metadata.url, bytes: metadata.bytes, sha256: metadata.sha256});
  console.log(`${release.role}: ${metadata.version} (${metadata.versionCode}), APK and metadata agree; ${sourceCount} source hashes checked`);
}

const labelIssues = checkReleaseVersionLabels(advertised);
assert.deepEqual(labelIssues, [], `Release labels: ${labelIssues.join('; ')}`);
console.log(`APK labels: ${advertised.length} advertised releases are non-empty, unique and honestly labelled`);

const windowsProject = await readFile(path.join(root, 'windows/GymOS.Windows.csproj'), 'utf8');
const windowsRelease = await readFile(path.join(root, 'app/lib/windows-release.ts'), 'utf8');
const sourceVersion = /<Version>([^<]+)<\/Version>/.exec(windowsProject)?.[1];
const previousVersion = /windowsPreviousVersion='([^']+)'/.exec(windowsRelease)?.[1];
const candidateVersion = /windowsSourceVersion='([^']+)'/.exec(windowsRelease)?.[1];
const labelLiteral = /windowsVersion='([^']+)'/.exec(windowsRelease)?.[1];
const labelDerived = /windowsVersion\s*=\s*windowsSourceVersion/.test(windowsRelease);
assert.ok(sourceVersion, 'Windows project version is missing');
assert.equal(candidateVersion, sourceVersion, 'Windows candidate differs from the current source project');
assert.ok(labelDerived || labelLiteral === candidateVersion, 'The Windows label must be the version the download link serves');
assert.ok(previousVersion, 'Previous downloadable Windows version is missing');
assert.match(windowsRelease, /windows-\$\{windowsPreviousVersion\}\/\$\{windowsInstallerName\(windowsPreviousVersion\)\}/, 'Fallback download URL must be built from the previous published version');
console.log(`Windows: source ${sourceVersion}; label ${labelDerived ? 'derived from the source version' : labelLiteral}; previous download ${previousVersion}`);

// Guides and manuals must quote the release the site actually serves. The version
// text used to be typed into the prose and drifted three releases behind the files.
const guideMetadata = {
  management: JSON.parse(await readFile(path.join(root, 'public/downloads/gymeg-management-android.json'), 'utf8')),
  members: JSON.parse(await readFile(path.join(root, 'public/downloads/gymeg-members-android.json'), 'utf8')),
  support: JSON.parse(await readFile(path.join(root, 'public/downloads/support-android.json'), 'utf8')),
};
const installerTemplate = /windowsInstallerName\s*=\s*\(version:string\)\s*=>\s*`([^`]+)`/.exec(windowsRelease)?.[1];
assert.ok(installerTemplate, 'The Windows installer name template is missing from app/lib/windows-release.ts');
// The guides quote the builds the site serves, which for Windows is the published record, not the
// version this repository is preparing. app/lib/app-versions.ts is the one place both are read.
const installerName = installerTemplate.replace('${version}', appVersions.windows);
const currentVersions = [appVersions.windows, appVersions.manager, appVersions.members, appVersions.support].sort();
const publishedFiles = new Set([installerName, ...Object.values(guideMetadata).map(m => path.basename(m.url))]);
const guides = JSON.parse(await readFile(path.join(root, 'app/lib/guides-data.json'), 'utf8'));
const guideText = [];
for (const guide of guides) {
  for (const value of [guide.ar, guide.en, guide.audience]) guideText.push(String(value ?? ''));
  for (const [ar, en, pairs] of guide.topics) {
    guideText.push(String(ar ?? ''), String(en ?? ''));
    for (const pair of pairs ?? []) guideText.push(String(pair[0] ?? ''), String(pair[1] ?? ''));
  }
}
// The guide text is stored with {{MANAGER}} / {{WINDOWS}} tokens and filled at render from the
// release records, so the file itself must carry no number at all; this is the same rule
// tests/version-single-source.test.mjs enforces, checked here against the built manuals too.
assert.deepEqual(guideText.join('\n').match(/(?<![\d.])[0-9]+(?:\.[0-9]+){2}(?![\d.])/g) ?? [], [], 'A guide was written with a version number instead of a token');
const allGuideText = fillVersionTokens(guideText.join('\n'));
assert.ok(!/\{\{[A-Z_]+\}\}/.test(allGuideText), 'A guide still shows an unfilled release token: the token map in app/lib/app-versions.ts is missing one');
assert.ok(!/GymEG-Windows-x64-/.test(allGuideText), 'A guide still names the retired bare Windows exe; the release publishes the installer');
for (const named of allGuideText.match(/GymEG-[A-Za-z0-9._-]+\.(?:exe|apk)/g) ?? []) {
  assert.ok(publishedFiles.has(named), `A guide names ${named}, which is not the file the release publishes`);
}
const claims = allGuideText.match(/(?:الإصدارات الحالية:|Current versions:)[^\n]*/g) ?? [];
assert.ok(claims.length >= 2, 'The guides no longer carry a current-versions line for this check to verify');
for (const claim of claims) {
  const sentence = claim.split(/\.\s/)[0];
  const quoted = (sentence.match(/\d+\.\d+\.\d+/g) ?? []).sort();
  assert.deepEqual(quoted, currentVersions, `A guide quotes ${quoted.join(', ') || 'no versions'}; the release is ${currentVersions.join(', ')}`);
}
for (const name of readdirSync(path.join(root, 'docs/manuals-sources')).filter(n => n.endsWith('.txt'))) {
  const text = await readFile(path.join(root, 'docs/manuals-sources', name), 'utf8');
  assert.ok(!/GymEG-Windows-x64-|Current versions:\s*Windows \d|الإصدارات الحالية:\s*Windows \d|الحزمة الحالية تتضمن Windows \d/.test(text), `${name}: versions must come from the release tokens, not from the prose`);
}
const manualManifest = JSON.parse(await readFile(path.join(root, 'public/manuals/manuals-manifest.json'), 'utf8'));
const expectedLine = appVersionLine();
assert.equal(manualManifest.versionLine, expectedLine, 'The manuals are stale: run scripts/build-manuals.py after a release bump');
// The manifest line is generated, so a release bump that rewrites only the manifest leaves the PDFs
// on the previous version: 1.1.37 shipped manuals that still said 1.1.36 and named the 1.1.36
// installer. The fingerprint comes from the same run as the PDFs, so a stale file cannot pass.
const manualFingerprint = JSON.parse(await readFile(path.join(root, 'public/manuals/manuals-fingerprint.json'), 'utf8'));
assert.equal(manualFingerprint.versionLine, expectedLine, 'The manuals fingerprint is stale: run scripts/build-manuals.py after a release bump');
for (const [name, hash] of Object.entries(manualFingerprint.files ?? {})) {
  const actual = createHash('sha256').update(await readFile(path.join(root, 'public/manuals', name))).digest('hex');
  assert.equal(actual, hash, `${name} is not the file the manuals were built from: run scripts/build-manuals.py`);
}
console.log(`Guides: ${claims.length} current-version lines quote ${currentVersions.join(' / ')}; installer ${installerName}; manuals match the release`);
