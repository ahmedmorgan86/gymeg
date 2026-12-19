// On a phone the assistant's floating button sits on top of the page's own text: measured on the
// live 390px page it covered 1310 px2 of the feature list (Arabic) and 598 px2 (English). Widening
// the spacing cannot fix it, because the text runs the full width and the button sits in the corner.
// So the phone gets no floating button at all, and the same panel opens from two places in the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const embed = readFileSync(new URL('../public/embed/gymeg-assistant.js', import.meta.url), 'utf8');
const site = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../app/public-site.module.css', import.meta.url), 'utf8');

test('the floating assistant button is not drawn on a phone', () => {
  assert.match(embed, /@media \(max-width:850px\)\{\.gymeg-embed__button,\.gymeg-embed__caption\{display:none!important\}\}/,
    'the floating button and its caption are hidden at 850px and below');
  assert.match(embed, /window\.gymegAssistantOpen = function \(\) \{ toggle\(true\); \}/,
    'the page can still open the panel on a phone');
});

test('the phone gets the assistant in the header and under the hero buttons', () => {
  assert.match(site, /className=\{styles\.assistantTool\}/, 'a header entry exists');
  assert.match(site, /className=\{styles\.askAssistant\}/, 'a full-width entry exists under the hero actions');
  assert.match(site, /openAssistant\(\)/, 'both entries open the same panel');
  assert.match(css, /@media \(max-width:850px\)\{[\s\S]*\.askAssistant\{display:flex;width:100%/, 'the full-width entry only shows on a phone');
  // The base rule has to beat `.headerTools button{display:grid}`, so it carries !important;
  // the phone block below re-enables the entry with the same weight.
  assert.match(css, /\.assistantTool\{display:none!important\}/, 'the header entry is off on desktop, where the floating button is the entry');
});
