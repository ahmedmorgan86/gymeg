// Contrast of every text/background pair on the public site that keeps a dark ground now that
// the page itself is light. Two defects reached the owner's build because the page was judged by
// eye: navigation at 1.2:1 and a band at 2.95:1. This reads the real stylesheet, resolves the
// tokens it declares, and fails when a pair drops below the threshold, so the next theme change
// cannot do that quietly.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../app/public-site.module.css', import.meta.url), 'utf8');
const globals = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

const rules = new Map();
for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const selector = match[1].trim().split('\n').pop().trim();
  rules.set(selector, (rules.get(selector) ?? '') + ';' + match[2]);
}

function declarations(selector) {
  const body = rules.get(selector);
  assert.ok(body, `the stylesheet no longer has a rule for ${selector}`);
  const out = new Map();
  for (const part of body.split(';')) {
    const at = part.indexOf(':');
    if (at > 0) out.set(part.slice(0, at).trim(), part.slice(at + 1).trim());
  }
  return out;
}

function lookup(name) {
  // The module first, then the global sheet, and later declarations win for equal specificity,
  // exactly as the cascade does.
  let value = null;
  for (const selector of ['.site', ':global(html[data-theme=light]) .site']) {
    const body = rules.get(selector) ?? '';
    for (const part of body.split(';')) {
      const at = part.indexOf(':');
      if (at > 0 && part.slice(0, at).trim() === name) value = part.slice(at + 1).trim();
    }
  }
  if (value) return value;
  for (const match of globals.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].trim();
    if (!/:root|\[data-theme|\.site/.test(selector)) continue;
    for (const part of match[2].split(';')) {
      const at = part.indexOf(':');
      if (at > 0 && part.slice(0, at).trim() === name) value = part.slice(at + 1).trim();
    }
  }
  return value;
}

function token(name) {
  let value = lookup(name);
  assert.ok(value, `token ${name} is not declared`);
  for (let hop = 0; hop < 5; hop += 1) {
    const indirect = value.match(/^var\((--[a-z0-9-]+)\)$/i);
    if (!indirect) break;
    value = lookup(indirect[1]);
    assert.ok(value, `token ${indirect[1]} is not declared`);
  }
  return value;
}

function rgb(value) {
  const text = String(value).trim();
  const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    let body = hex[1];
    if (body.length === 3) body = body.split('').map((c) => c + c).join('');
    return [0, 2, 4].map((i) => parseInt(body.slice(i, i + 2), 16));
  }
  const functional = text.match(/^rgba?\(\s*([0-9.]+)[ ,]+([0-9.]+)[ ,]+([0-9.]+)/i);
  if (functional) return [1, 2, 3].map((i) => Math.round(Number(functional[i])));
  assert.fail(`not a colour: ${text}`);
}

function luminance([r, g, b]) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function ratio(fg, bg) {
  const a = luminance(rgb(fg));
  const b = luminance(rgb(bg));
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

// The worst stop of a gradient: the lightest ground under light text.
// A ground is whatever the declaration actually paints: a hex stop, an rgb() stop, or a token
// that resolves to one. Reading only hex stops made this test blind the moment a theme moved to
// var(--...) - it failed with "no hex stop" instead of measuring the colour, which is the one
// thing it exists to do.
function resolveColour(value) {
  let v = String(value ?? '').trim();
  for (let hop = 0; hop < 5; hop += 1) {
    const indirect = v.match(/^var\((--[a-z0-9-]+)\)$/i);
    if (!indirect) break;
    const next = lookup(indirect[1]) ?? globals.match(new RegExp(indirect[1] + ':\\s*([^;}\\n]+)'))?.[1];
    if (!next) break;
    v = next.trim();
  }
  return v;
}

function lightestHex(selector) {
  const background = declarations(selector).get('background') ?? '';
  const found = [...background.matchAll(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|var\(--[a-z0-9-]+\))/g)]
    .map((m) => resolveColour(m[0]))
    .filter((value) => /^#[0-9a-fA-F]{3,8}$/.test(value) || /^rgba?\(/i.test(value));
  assert.ok(found.length, `${selector} has no colour stop to measure against`);
  return found.sort((x, y) => luminance(rgb(y)) - luminance(rgb(x)))[0];
}

const PAIRS = [
  ['header navigation and wordmark', token('--band-ink'), token('--band'), 4.5],
  ['header brand subtitle', token('--band-sub'), token('--band'), 4.5],
  // The design paints these from --g2-ink, which is light on the dark band and dark on the light
  // one. Measuring a hardcoded white here would have passed the dark theme and missed the light.
  ['hero heading', token('--band-ink'), lightestHex('.heroBand'), 3],
  ['hero paragraph and checks', token('--band-sub'), lightestHex('.heroBand'), 4.5],
  ['figures strip value', token('--band-ink'), token('--band'), 3],
  ['figures strip label', token('--band-sub'), token('--band'), 4.5],
  ['trial band heading', '#ffffff', lightestHex('.activation'), 3],
  ['trial band paragraph', '#c4c4d6', lightestHex('.activation'), 4.5],
  ['trial band step list', '#ffffff', lightestHex('.activation'), 4.5],
  ['plan card body on the light page', token('--landing-sub'), token('--surface'), 4.5],
  // Lighthouse, mobile emulation, 17 Dec: the excluded-feature rows were #938ba0 on #fcfcfe at
  // 3.18:1 because the row was painted at 70% opacity. Solid --landing-sub on the darkest card
  // ground measures 5.75:1. Excluded rows are marked by the X beside them, not by being faint.
  ['excluded plan feature row', token('--landing-sub'), token('--surface'), 4.5],
  ['faq answer on the light page', token('--landing-sub'), token('--surface'), 4.5]
];

test('every dark-ground text pair on the public site clears its threshold', () => {
  const failures = [];
  for (const [label, fg, bg, minimum] of PAIRS) {
    const value = ratio(fg, bg);
    if (value < minimum) failures.push(`${label}: ${fg} on ${bg} is ${value.toFixed(2)}:1, needs ${minimum}:1`);
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('an excluded plan row is not dimmed into the ground it sits on', () => {
  const rule = declarations('.planFeatures li[data-on=false]');
  const opacity = Number(rule.get('opacity') ?? 1);
  assert.equal(opacity, 1, 'opacity below 1 composites the text towards the card and drops it under 4.5:1');
  assert.ok(ratio(rule.get('color').replace(/^var\((--[a-z0-9-]+)\)$/i, (_, n) => token(n)), token('--surface')) >= 4.5);
});

test('the header sets its own colour, so it does not inherit the light page ink', () => {
  const header = declarations('.header');
  assert.equal(header.get('color'), 'var(--band-ink)', 'the header must set color, not only the custom property');
  assert.ok(ratio(token('--band-ink'), token('--band')) >= 4.5);
});

/* The trial button sits inside <main class="site"> on the marketing pages, where `.site a{color:inherit}`
   (0,1,1) beat `.trial` (0,1,0): the button took the page's body ink and measured 3.00:1 on /, /features
   and /about while the same button on /pricing measured 5.49:1. A guard that only reads `.header` does
   not cover it, so this one reads the rule that wins: two classes deep, no !important, same token. */
test('the trial button keeps the on-accent token inside the page that inherits its ink', () => {
  assert.match(css, /\.site a\s*\{[^}]*color:\s*inherit/, 'the page rule that beat the button is still in the sheet');
  const header = readFileSync(new URL('../app/public-header.module.css', import.meta.url), 'utf8');
  assert.match(header, /\.bar \.trial,\s*\.barDocument \.trial,\s*\.bar \.mobileTrial,\s*\.barDocument \.mobileTrial \{\s*color: var\(--on-accent\);/, 'two classes must beat the page rule, on the token the other purple buttons use');
  assert.doesNotMatch(header, /\.mobileTrial \{[^}]*!important/, 'and the hand-applied !important stays gone');
});
