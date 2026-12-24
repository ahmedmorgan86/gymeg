import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// 23 December 2026, from the reviewer's repro on the live build: open the full report on Main
// (864 rows), switch the branch selector to DemoB, wait - the frame still showed Main, 864 rows.
// Pressing the button again then produced DemoB, 267 rows.
//
// The cause was not the frame and not the export route: the page stored the report URL in state
// when the button was pressed, so the open preview kept rendering the selection that existed at
// that moment. A club that changes the branch and prints gets the branch it already left, which
// is a data-correctness defect, not a cosmetic one.
//
// The fix is structural: the preview is a flag, and the URL it loads is derived from the current
// selection on every render. These assertions fail if the snapshot comes back.
test('the report preview is built from the selection on screen, not from a stored snapshot', () => {
  const src = read('app/reports-page.tsx');

  assert.ok(
    !/setPreview\(\s*reportUrl\s*\)/.test(src),
    'app/reports-page.tsx stores the report URL in state again: an open preview would keep the old branch',
  );
  assert.ok(
    !/useState\(\s*''\s*\)[^;]*preview/.test(src) && !/const \[preview,[^\]]*\]\s*=\s*useState\(\s*''\s*\)/.test(src),
    'app/reports-page.tsx keeps the preview URL as a string in state again',
  );

  const frame = src.slice(src.indexOf('<ReportPreview'), src.indexOf('/>', src.indexOf('<ReportPreview')));
  assert.ok(frame.length > 0, 'app/reports-page.tsx no longer renders ReportPreview');
  assert.match(frame, /url=\{reportUrl\}/, 'ReportPreview must load the URL derived from the current selection');
  assert.match(frame, /key=\{reportUrl\}/, 'ReportPreview must be re-keyed by that URL, so a new selection is a new frame');
});

test('the export route is the only place that decides what the report contains', () => {
  const src = read('app/reports-page.tsx');
  const url = /const reportUrl='\/api\/reports\/export\?'\+new URLSearchParams\(\{([^}]*)\}\)/.exec(src);
  assert.ok(url, 'the report URL is no longer built from a single URLSearchParams block');
  for (const field of ['owner', 'branch', 'from', 'to', 'lang']) {
    assert.match(url[1], new RegExp(`\\b${field}\\b`), `the report URL no longer carries ${field}`);
  }
});
