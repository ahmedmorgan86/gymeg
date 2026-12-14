import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const globalCss = readFileSync(new URL('../app/gymeg-design.css', import.meta.url), 'utf8');
const memberCss = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
const memberApp = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

const rule = (css, selector) => {
  const at = css.indexOf(selector + '{');
  assert.notEqual(at, -1, 'missing rule: ' + selector);
  const end = css.indexOf('}', at);
  return css.slice(at + selector.length + 1, end);
};
const px = (body, prop) => {
  const m = body.match(new RegExp(prop + ':(-?[\\d.]+)px'));
  assert.ok(m, 'missing ' + prop + ' in: ' + body.slice(0, 80));
  return Number(m[1]);
};

// The global control rule carries `padding:11px 13px` and five :not([type=...]) guards, which outranks
// `.member-login .member-field-with-toggle input{padding-inline-end:46px}`. Unless it skips the toggle field,
// the reserve never applies and the PIN text runs under the show/hide eye in Arabic RTL.
test('global control padding rule does not claim the field-with-toggle inputs', () => {
  const globalInput = globalCss.split('\n').find((l) => l.startsWith('input:not([type=checkbox])') && l.includes('padding:'));
  assert.ok(globalInput, 'global control rule with padding not found');
  const selector = globalInput.slice(0, globalInput.indexOf('{'));
  assert.match(selector, /:not\(\.member-field-input\)/, 'global rule must exclude .member-field-input');
});

// The sign-in PIN is the six-box entry now: one box per digit and no inline eye button, so
// the old defect (digits running under the toggle in Arabic RTL) is designed out rather than
// padded around. What must hold is that the form renders that component and the single
// masked field with its toggle has not come back.
test('the member login PIN is the six-box entry, not a single field with a toggle', () => {
  assert.match(memberApp, /<PinBoxes\b/, 'the sign-in form renders the six-box PIN entry');
  assert.match(memberApp, /import PinBoxes from '\.\/pin-boxes'/, 'and it is the member PIN component');
  assert.equal(memberApp.includes('name="pin"'), false, 'the single PIN field is gone');
  assert.equal(memberApp.includes('showLoginPin'), false, 'the show/hide toggle went with it');
});

// 46px of inline-end padding has to cover the button plus its inset, otherwise the digits reach it.
for (const selector of ['.member-login .member-field-with-toggle input', '.member-mobile-app .member-field-with-toggle input']) {
  test('reserved inline-end padding clears the toggle: ' + selector, () => {
    const body = rule(memberCss, selector);
    const reserved = px(body, 'padding-inline-end');
    const toggle = rule(memberCss, '.member-field-toggle');
    const width = px(toggle, 'width');
    const inset = px(toggle, 'inset-inline-end');
    assert.ok(reserved >= width + inset, `reserved ${reserved}px < toggle ${width}px + inset ${inset}px`);
  });
}

test('the member login input keeps its own padding now that the global rule skips it', () => {
  const body = rule(memberCss, '.member-login input');
  assert.match(body, /padding:14px/, 'member login input must still declare its own padding');
});
