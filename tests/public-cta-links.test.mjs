import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

// Every call to action on a public page must go where its own words say it goes. The pricing
// button under the trial block once pointed at /clubs, so it dropped a visitor into a sign-in
// page instead of the prices.
const root = new URL('../app/', import.meta.url);
const files = [];
for (const entry of readdirSync(root)) {
  const path = join(root.pathname, entry);
  if (entry.endsWith('.tsx')) files.push(path);
  else if (statSync(path).isDirectory() && ['features', 'pricing', 'faq', 'en'].includes(entry)) {
    for (const inner of readdirSync(path)) if (inner.endsWith('.tsx')) files.push(join(path, inner));
  }
}

// label fragment -> the path its link has to contain
const rules = [
  {label: /الأسعار|Plans and prices|prices/i, path: '/pricing'},
  // The trial walk-through at /demo ends with its own "create an account" button, so a trial
  // call to action may open either the walk-through or registration, never anywhere else.
    // «ابدأ التجربة» (the definite form) is the trial button on /features; without it in the
  // pattern the sweep skipped that button entirely instead of checking where it goes.
  {label: /ابدأ تجربة|ابدأ تجربتك|ابدأ التجربة|Start the 30-day trial|Start your 30-day trial|Start the trial/i, path: ['/demo', '/sign-in']},
  {label: /المميزات|Features/i, path: '/features'},
];

const anchors = [];
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  // <Link ... href={...}>…label…</Link>  and  <a ... href="...">…label…</a>
  for (const m of source.matchAll(/<(Link|a)\b([^>]*)>([\s\S]{0,200}?)<\/\1>/g)) {
    const attrs = m[2];
    const hrefAttr = /href=(\{[^}]*\}|"[^"]*")/.exec(attrs)?.[1];
    if (!hrefAttr) continue;
    // href={en ? '/en/pricing' : '/pricing'} holds two paths; both must obey the rule.
    const hrefs = [...hrefAttr.matchAll(/['"`]([^'"`]+)['"`]/g)].map((x) => x[1])
      .filter((h) => !h.startsWith('http') && !h.startsWith('#') && !h.startsWith('mailto:'));
    if (!hrefs.length) continue;
    // The label sits in the JSX text and inside t('عربي','English'), so keep both.
    const label = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!label) continue;
    for (const href of hrefs) anchors.push({file: file.replace(root.pathname, 'app/'), href, label});
  }
}

test('the sweep actually read the public pages', () => {
  assert.ok(anchors.length > 20, `expected a real page full of links, saw ${anchors.length}`);
});

test('a call to action goes where its words say it goes', () => {
  const wrong = [];
  for (const anchor of anchors) {
    for (const rule of rules) {
      const allowed = Array.isArray(rule.path) ? rule.path : [rule.path];
      if (rule.label.test(anchor.label) && !allowed.some((p) => anchor.href.includes(p))) {
        wrong.push(`${anchor.file}: "${anchor.label}" points at ${anchor.href}, expected ${allowed.join(' or ')}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});
