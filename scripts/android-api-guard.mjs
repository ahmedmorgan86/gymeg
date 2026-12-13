// Fails when an Android app in this repository names a type newer than its minSdk somewhere the
// runtime resolves before any try/catch can run: a method signature, a field type, or a static
// initialiser. Those are resolved when the class is verified, so a single one takes the whole app
// down at launch - which is exactly how 1.1.23 stopped opening. Body usages inside an
// `if (Build.VERSION.SDK_INT >= N)` branch are fine and are not flagged here.
//
//   node scripts/android-api-guard.mjs            # exit 1 on a violation
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// Types whose class only exists from the API level shown. Keys are matched on word boundaries.
const HIGH_API = {
  BiometricPrompt: 28,
  BiometricManager: 29,
  BiometricManager_Authenticators: 30,
  KeyGenParameterSpec_AuthPerUse: 30,
  DisplayCutout: 28,
  WindowInsetsController: 30,
  NotificationChannel: 26,
  Context_createDeviceProtectedStorageContext: 24,
};
// Names that must not appear in app sources at all: deprecated APIs this project has replaced.
const BANNED = { FingerprintManager: 'use BiometricPrompt with a CryptoObject' };
// Only the member app is migrated so far. Support and Manager still carry the deprecated
// fingerprint API and are fixed in their own pull request with rebuilt APKs; adding them here
// before that would fail the build for a reason nobody is acting on.
const APPS = [
  ['members', 'mobile-android/members', 26],
];

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const file = path.join(dir, name);
  return statSync(file).isDirectory() ? walk(file) : [file];
});
const strip = (line) => line.replace(/\/\/.*$/, '').replace(/"(?:[^"\\]|\\.)*"/g, '""');
// Lines that are comment text, and anonymous callback overrides: an override lives inside an
// inner class that is only instantiated from a guarded branch, so its signature is resolved when
// that branch runs, not when the outer class is verified.
const skip = (line) => /^\s*(\*|\/\*|\/\/)/.test(line) || /@Override/.test(line);
// A declaration is a line that introduces a method, a field or a static block.
const isMethodDeclaration = (line) => /^\s*(?:@\w+\s+)*(?:(?:public|private|protected|static|final|abstract|synchronized|native|default)\s+)*[\w.<>\[\],\s?]+\s+\w+\s*\([^;]*$/.test(line) && !line.trim().startsWith('return');
const isFieldDeclaration = (line) => /^\s*(?:(?:public|private|protected|static|final|volatile|transient)\s+)+[\w.<>\[\],\s?]+\s+\w+\s*(?:=|;)/.test(line);

const problems = [];
for (const [name, dir, minSdk] of APPS) {
  for (const file of walk(dir).filter((f) => f.endsWith('.java'))) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((raw, index) => {
      if (skip(raw)) return;
      const line = strip(raw);
      for (const [type, banned] of Object.entries(BANNED)) {
        if (new RegExp(`\\b${type}\\b`).test(line)) {
          problems.push(`${file}:${index + 1} uses the removed ${type} (${banned})`);
        }
      }
      const declaration = isMethodDeclaration(line) || isFieldDeclaration(line);
      if (!declaration) return;
      for (const [type, api] of Object.entries(HIGH_API)) {
        const plain = type.split('_')[0];
        if (api > minSdk && new RegExp(`\\b${plain}\\b`).test(line)) {
          problems.push(`${file}:${index + 1} names ${plain} (API ${api} > minSdk ${minSdk}) in a ${isMethodDeclaration(line) ? 'method signature' : 'field'}; it must stay inside an SDK_INT branch in a body`);
        }
      }
    });
  }
}

if (problems.length) {
  console.error(`Android API guard: ${problems.length} problem${problems.length === 1 ? '' : 's'}\n`);
  for (const problem of problems) console.error('  ' + problem);
  console.error('\nA type newer than minSdk may only be used inside `if (Build.VERSION.SDK_INT >= N)` in a method body.');
  process.exit(1);
}
console.log(`Android API guard: clean across ${APPS.length} apps (no API-above-minSdk type in a signature, field or static initialiser, and no deprecated fingerprint API).`);
