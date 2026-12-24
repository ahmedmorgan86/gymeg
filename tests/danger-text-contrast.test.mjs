import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

/* Danger text on a background tinted with the same hue. The contrast that matters is against the
   composited background - the tint over the surface - not against the surface itself. Measured on
   the live member console on 24 December: #ef4444 on #d33a3a15 over the club's own surface #1b1729
   was rgb(42,26,42) and 4.36, while the same red on the plain surface read 4.65. */

const SURFACES = {
  'dark, kit surface': [18, 18, 26],
  'dark, club surface': [27, 23, 41],
  'light, kit surface': [251, 251, 253],
  'light, raised surface': [237, 237, 242]
};

function css(dir = 'app') {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return css(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

function hex(value) {
  const h = value.replace('#', '');
  const alpha = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
  return {rgb: [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), alpha};
}

function luminance([r, g, b]) {
  const f = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function composite(tint, alpha, surface) {
  return tint.map((channel, i) => Math.round(surface[i] * (1 - alpha) + channel * alpha));
}

function warningText() {
  const css = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');
  const dark = css.match(/:where\(\[data-color-mode=dark\][^{]*\{[^}]*--pt-warning-text:(#[0-9a-fA-F]{6})/)?.[1];
  const light = css.match(/html\[data-color-mode=light\]\{[^}]*--pt-warning-text:(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(dark && light, 'both warning text tokens must exist');
  return {dark: hex(dark).rgb, light: hex(light).rgb};
}

function dangerText() {
  const css = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');
  const dark = css.match(/:where\(\[data-color-mode=dark\][^{]*\{[^}]*--pt-danger-text:(#[0-9a-fA-F]{6})/)?.[1];
  const light = css.match(/html\[data-color-mode=light\]\{[^}]*--pt-danger-text:(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(dark && light, 'both danger text tokens must exist');
  return {dark: hex(dark).rgb, light: hex(light).rgb};
}

function failuresFor(token, text) {
  const failures = [];
  for (const file of css()) {
    const source = readFileSync(file, 'utf8');
    for (const rule of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const body = rule[2];
      if (!new RegExp(`color:\\s*var\\(${token}`).test(body)) continue;
      const background = body.match(/background:\s*(#[0-9a-fA-F]{8})/)?.[1];
      if (!background) continue;
      const tint = hex(background);
      for (const [name, surface] of Object.entries(SURFACES)) {
        const colour = name.startsWith('dark') ? text.dark : text.light;
        const ratio = contrast(colour, composite(tint.rgb, tint.alpha, surface));
        if (ratio < 4.5) failures.push(`${file} ${rule[1].trim().slice(0, 40)} ${background} on ${name} = ${ratio.toFixed(2)}`);
      }
    }
  }
  return failures;
}

test('warning text clears 4.5 on its own tint, composited over every surface', () => {
  assert.deepEqual(failuresFor('--pt-warning-text', warningText()), [], 'a warning text tint puts the text under 4.5');
});

test('danger text clears 4.5 on its own tint, composited over every surface', () => {
  const text = dangerText();
  const failures = [];
  for (const file of css()) {
    const source = readFileSync(file, 'utf8');
    for (const rule of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const body = rule[2];
      if (!/color:\s*var\(--pt-danger-text/.test(body)) continue;
      const background = body.match(/background:\s*(#[0-9a-fA-F]{8})/)?.[1];
      if (!background) continue;
      const tint = hex(background);
      for (const [name, surface] of Object.entries(SURFACES)) {
        const colour = name.startsWith('dark') ? text.dark : text.light;
        const ratio = contrast(colour, composite(tint.rgb, tint.alpha, surface));
        if (ratio < 4.5) failures.push(`${file} ${rule[1].trim().slice(0, 40)} ${background} on ${name} = ${ratio.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(failures, [], 'a danger text tint puts the text under 4.5');
});
