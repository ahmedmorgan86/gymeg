// The repeated section CTA on /features is a link inside .site, where `.site a{color:inherit}`
// outranks a bare class. Its label inherited the muted body ink instead of the colour the rule
// named, and measured 1.77:1 on the accent fill; the trial bar's link measured 3.61:1. Two CTAs
// repeated down the whole page, neither readable. This reads the real stylesheet and the real
// tokens and fails if the pair stops being stated on a selector that wins, or drops below 4.5:1.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const features = readFileSync(new URL('../app/features/features.module.css', import.meta.url), 'utf8');
const design = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');
const globals = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

function declarations(sheet, selector) {
  const at = sheet.indexOf(selector + '{');
  assert.ok(at >= 0, `the stylesheet no longer has a rule for ${selector}`);
  const end = sheet.indexOf('}', at);
  const out = new Map();
  for (const part of sheet.slice(at + selector.length + 1, end).split(';')) {
    const colon = part.indexOf(':');
    if (colon > 0) out.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
  }
  return out;
}

function token(name) {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,8})`).exec(design + globals);
  assert.ok(match, `token ${name} is not declared`);
  return match[1];
}

function luminance(hex) {
  let body = hex.replace('#', '');
  if (body.length === 3) body = body.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(body.slice(i, i + 2), 16));
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function ratio(fg, bg) {
  const [light, dark] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// Both CTAs: the section line's button, and the bar that follows the reader down the page.
const CTAS = ['.tryLine .tryLineButton', '.trialBar .trialBarLink'];

// The fill these CTAs paint is the shared button token (app/buttons.css) rather than the site
// pair spelled out per page, so the assertion follows the token instead of the literal name.
// It stays strict in the direction that matters: the button token must BE the site's primary
// pair, so a fill that drifts from --pt-primary/--on-accent cannot pass by being renamed.
test('the section CTA and the trial bar state their own pair instead of inheriting one', () => {
  const buttons = readFileSync(new URL('../app/buttons.css', import.meta.url), 'utf8');
  assert.match(buttons, /--btn-bg:\s*(var\(--pt-primary(\s*,[^)]*)?\)|#7C3AED)/i, 'the button fill must be the site primary');
  assert.match(buttons, /--btn-fg:\s*(var\(--on-accent(\s*,[^)]*)?\)|#FBFAFF)/i, 'the button label must be the site on-accent');
  for (const selector of CTAS) {
    const rule = declarations(features, selector);
    assert.equal(rule.get('background'), 'var(--btn-bg)', `${selector} must paint the fill itself`);
    assert.equal(rule.get('color'), 'var(--btn-fg)', `${selector} must set its label colour; inheriting it is the defect`);
  }
});

test('both CTAs clear 4.5:1 on their own fill', () => {
  const value = ratio(token('--on-accent'), token('--pt-primary'));
  assert.ok(value >= 4.5, `the CTA label on its fill is ${value.toFixed(2)}:1, needs 4.5:1`);
});
