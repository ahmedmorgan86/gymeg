/**
 * One source for every app version number the site prints.
 *
 * 24 December 2026: /downloads said the management app was 1.1.28 and the members app 1.1.30 while
 * the workspace settings said 1.1.29 and 1.1.31. The same two apps, two numbers, on two pages. They
 * agree today only because someone happened to regenerate both; nothing stopped them drifting apart
 * again. The numbers were typed in several places - a page, a guide, a PDF, a redirect table - and
 * each copy went stale on its own schedule.
 *
 * This module is the only place a version number comes from. It reads the published release records
 * (the same files the download links and the APK bytes are served from), so the number a visitor
 * reads is the number of the build they actually download. Nothing here is typed by hand: the four
 * records are written by the release workflows.
 *
 * Pages, guides and PDF sources must not carry a version literal at all. tests/version-single-source
 * .test.mjs fails on any that appears, in code or inside Arabic prose.
 */
import managementRelease from '../../public/downloads/gymeg-management-android.json' with {type: 'json'};
import membersRelease from '../../public/downloads/gymeg-members-android.json' with {type: 'json'};
import supportRelease from '../../public/downloads/support-android.json' with {type: 'json'};
import {windowsReleaseRecord} from './windows-release-record.ts';
import {windowsInstallerName, windowsSourceVersion} from './windows-release.ts';

export type AppVersions = {manager: string; members: string; support: string; windows: string};

/** The four published builds. Windows is the record the installer route serves, not the version
 *  this repository is preparing: while a bump is in flight the two differ, and printing the
 *  candidate would put a number on the page that nobody can download. */
export const appVersions: AppVersions = {
  manager: managementRelease.version,
  members: membersRelease.version,
  support: supportRelease.version,
  windows: windowsReleaseRecord.version,
};

/** True while the repository builds a Windows version whose release is not published yet. The page
 *  still prints the downloadable one and says the new build is on its way (windowsPendingLine). */
export const windowsVersionPending = windowsSourceVersion !== appVersions.windows;

/** What each card links to, taken from the same records as the number above it. */
export const appDownloads = {
  manager: {version: appVersions.manager, url: managementRelease.url, minAndroid: managementRelease.minAndroid},
  members: {version: appVersions.members, url: membersRelease.url, minAndroid: membersRelease.minAndroid},
  support: {version: appVersions.support, url: supportRelease.url, minAndroid: supportRelease.minAndroid},
  windows: {
    version: appVersions.windows,
    installer: windowsInstallerName(appVersions.windows),
    url: windowsReleaseRecord.url,
  },
};

/** The one sentence that names all four builds, in the order the guides and the manuals use. */
export function appVersionLine(versions: AppVersions = appVersions): string {
  return `Android Management ${versions.manager} | Members ${versions.members} | Support ${versions.support} | Windows ${versions.windows}`;
}

/** The tokens the guide and manual sources carry instead of a number. scripts/build-manuals.py
 *  builds the same map from the same records for the PDFs; keep the two in step. */
export function appVersionTokens(versions: AppVersions = appVersions): Record<string, string> {
  return {
    '{{MANAGER}}': versions.manager,
    '{{MEMBERS}}': versions.members,
    '{{SUPPORT}}': versions.support,
    '{{WINDOWS}}': versions.windows,
    '{{WINDOWS_INSTALLER}}': windowsInstallerName(versions.windows),
    '{{SUPPORT_APK}}': `GymEG-Support-Android-${versions.support}.apk`,
  };
}

export function fillVersionTokens(text: string, versions: AppVersions = appVersions): string {
  let filled = text;
  for (const [token, value] of Object.entries(appVersionTokens(versions))) {
    filled = filled.split(token).join(value);
  }
  return filled;
}

/** Fill the tokens inside a guide-shaped value: every string, at any depth. */
export function fillVersionsDeep<T>(value: T, versions: AppVersions = appVersions): T {
  if (typeof value === 'string') return fillVersionTokens(value, versions) as unknown as T;
  if (Array.isArray(value)) return value.map((item) => fillVersionsDeep(item, versions)) as unknown as T;
  if (value && typeof value === 'object') {
    const filled: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      filled[key] = fillVersionsDeep(item, versions);
    }
    return filled as T;
  }
  return value;
}
