// One download path for a club's full backup, so the workspace panel and the closed-club screen
// cannot drift apart: same order, same file name, same bounds.
//
// Version 3 streams straight to disk in Chrome and Edge; when the server answers that its
// backend has no version 3, the version 2 JSON body is saved instead. Both are bounded, because
// a download that never settles leaves a button disabled for good.
import {downloadBackupText, downloadBackupV3} from './backup-client';

const DOWNLOAD_TIMEOUT_MS = 120000;

const withTimeout = <T,>(work: Promise<T>, ms: number, code: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(code)), ms);
    work.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });

function saveBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'GymEG-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadClubBackup(owner: string, onProgress?: (text: string) => void): Promise<void> {
  try {
    const blob = await withTimeout(
      downloadBackupV3(owner, undefined, (done, total) => onProgress?.(`${Math.round(done / 1048576)} / ${Math.max(1, Math.round(total / 1048576))} MB`)),
      DOWNLOAD_TIMEOUT_MS,
      'downloadTimeout',
    );
    if (blob) saveBlob(blob);
    return;
  } catch (error) {
    // Only "this backend has no version 3" falls through to the version 2 body; every other
    // refusal keeps its own code so the screen can say what happened.
    if (!(error instanceof Error && error.message === 'unsupportedBackend')) throw error;
  }
  const text = await withTimeout(downloadBackupText(owner), DOWNLOAD_TIMEOUT_MS, 'downloadTimeout');
  saveBlob(new Blob([text], { type: 'application/json' }));
}
