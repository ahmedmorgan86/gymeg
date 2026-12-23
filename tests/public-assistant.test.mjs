import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPublicSystemPrompt} from '../app/lib/public-assistant.ts';

const route = readFileSync(new URL('../app/api/public-assistant/route.ts', import.meta.url), 'utf8');
const prompt = readFileSync(new URL('../app/lib/public-assistant.ts', import.meta.url), 'utf8');
const assistant = readFileSync(new URL('../app/lib/assistant.ts', import.meta.url), 'utf8');

test('the public assistant stays closed unless its own flag is on', () => {
  assert.match(route, /process\.env\.GYMOS_PUBLIC_ASSISTANT !== '1'/, 'must gate on GYMOS_PUBLIC_ASSISTANT');
  assert.doesNotMatch(route, /process\.env\.GYMOS_ASSISTANT !== '1'/, 'must not ride the console flag');
});

test('the public assistant never reads a session, a club or member data', () => {
  assert.doesNotMatch(route, /from '\.\.\/\.\.\/lib\/server-workspace'/, 'no workspace context import');
  assert.doesNotMatch(route, /await context\(\)/, 'no session lookup');
  assert.doesNotMatch(route, /tenantId|memberId|clubId/, 'no tenant or member identifiers');
});

test('the public assistant caps each visitor address and says so at the cap', () => {
  assert.match(route, /GYMOS_PUBLIC_ASSISTANT_DAILY_LIMIT \|\| 15/, 'daily cap default');
  assert.match(route, /createHash\('sha256'\)/, 'visitor address must be hashed');
  assert.match(route, /public-assistant:\$\{visitorKey\(request\)\}/, 'rate-limit key is the hashed address');
  assert.match(route, /error: 'dailyLimit'/, 'cap must be a named error');
  assert.match(route, /CAP_AR[\s\S]{0,200}CAP_EN|message: lang === 'ar' \? CAP_AR : CAP_EN/, 'cap must carry a plain message');
});

test('the public assistant redacts the visitor message and uses the public prompt', () => {
  assert.match(route, /const message = redactText\(parsed\.data\.message\)/, 'message must be redacted');
  // Updated 2026-12-17: the route now reads the catalogue into `plans` once, so the same rows feed the
  // prompt and the figure check that verifies the answer. The catalogue still comes from the pricing page.
  assert.match(route, /const plans = await publishedPlans\(\)/, 'the catalogue is read once per request');
  assert.match(route, /buildPublicSystemPrompt\(lang, plans\)/, 'public prompt, not the console guide');
});

test('the public prompt quotes published prices but never invents one', () => {
  // The plans on /pricing are public and the owner publishes them, so the assistant may
  // state them. It may not invent a discount, a bespoke term or a number of its own.
  assert.match(prompt, /quote the plans published on \/pricing/, 'published prices are allowed');
  assert.match(prompt, /Never invent a discount/, 'no invented discount');
  assert.match(prompt, /never change or round a number/, 'no arithmetic on a price');
  assert.match(prompt, /say you cannot confirm the number rather than guess it/, 'no guessing when unsure');
  assert.doesNotMatch(prompt, /Never state a price/, 'the blanket ban is gone');
  assert.match(prompt, /no access to any club, member/, 'no account data');
  assert.match(prompt, /Never promise a feature/, 'no invented promises');
  assert.match(prompt, /do not ask for or accept personal data/i, 'no personal data collection');
});

test('a custom system prompt drops the console section tool', () => {
  // The console prompt now takes the section and the question, so its steps can be scoped to them.
  assert.match(assistant, /options\.systemPrompt \?\? buildSystemPrompt\(options\.lang, \{section: options\.section, question: options\.message\}\)/);
  assert.match(assistant, /\.\.\.\(options\.systemPrompt \? \{\} : \{tools:/, 'no open_section tool for the public assistant');
});

test('a soft upstream failure is retried once and never surfaces as a 5xx page', () => {
  assert.match(route, /if \(!result\.ok && result\.reason !== 'busy'\) \{\n    result = await askAssistant/, 'a soft failure is retried once on the same model');
  assert.match(route, /const status = result\.reason === 'busy' \? 429 : 503/, 'soft failure is 503, not 502');
  assert.doesNotMatch(route, /: 502/, 'no 502 from this route');
  assert.match(route, /message:\s*\n?\s*lang === 'ar'/, 'failure carries a plain message in both languages');
});

test('the catalogue the pricing page reads is what the assistant may quote', async () => {
  const {planCatalogue} = await import('../app/lib/public-assistant.ts');
  const plans = [
    {id: 'basic', name: 'Basic', currency: 'EGP', monthlyMinor: 50000, annualMinor: 500000, limits: {branches: 1, members: 150, staff: 5}, features: {sms: true, pulse: false, whatsappAutomation: false, gates: false}},
    {id: 'pro', name: 'Pro', currency: 'EGP', monthlyMinor: 140000, annualMinor: 1400000, limits: {branches: 100, members: 10000, staff: 1000}, features: {sms: true, pulse: true, whatsappAutomation: true, gates: true}},
  ];
  const block = planCatalogue(plans);
  assert.match(block, /Basic: 500 EGP per month, or 5,000 EGP per year/, 'monthly and yearly, formatted from the catalogue');
  assert.match(block, /Pro: 1,400 EGP per month/, 'every plan, not just the first');
  assert.match(block, /before any tax or transfer fee/, 'the tax note travels with the numbers');
  assert.match(block, /Do not add, round or compute any other number/, 'no arithmetic on a price');
});

test('with no catalogue the prompt forbids a figure instead of guessing', async () => {
  const {planCatalogue} = await import('../app/lib/public-assistant.ts');
  for (const missing of [undefined, [], [{id: 'x', name: '', currency: 'EGP', monthlyMinor: 0, annualMinor: 0}]]) {
    const block = planCatalogue(missing);
    assert.match(block, /Do not state any price or figure/, 'no number without a catalogue');
    assert.match(block, /pricing page/, 'points at the page');
  }
});

test('the route reads the catalogue the pricing page reads, per request', () => {
  assert.match(route, /const plans = await publishedPlans\(\)/, 'the catalogue reaches the prompt');
  assert.match(route, /buildPublicSystemPrompt\(lang, plans\)/, 'the catalogue reaches the prompt');
  assert.match(route, /import \{ publishedPlans \} from '\.\.\/\.\.\/lib\/public-plans'/, 'the same source the pricing page uses');
});

test('the prompt carries the trial, the sign-up steps and the payment facts the site publishes', () => {
  assert.match(prompt, /free trial lasts 14 days from activation/, 'the trial length');
  assert.match(prompt, /create the owner account, confirm the email/, 'the sign-up steps');
  assert.match(prompt, /InstaPay or wallet transfer/, 'how payment works');
  assert.match(prompt, /no automatic charge/, 'no surprise charge');
});

test('the free chain never contains a paid model and tries each free model once', async () => {
  const {assistantModelChain, FREE_ASSISTANT_MODELS} = await import('../app/lib/assistant-models.ts');
  const chain = assistantModelChain({});
  assert.deepEqual(chain, [...FREE_ASSISTANT_MODELS], 'the default chain is the free list, in order');
  assert.equal(new Set(chain).size, chain.length, 'no model is tried twice');
  for (const model of chain) {
    assert.ok(!/pro|preview-tts|image/i.test(model), model + ': no paid or non-text model in the chain');
  }
  const withConfigured = assistantModelChain({GYMOS_PUBLIC_ASSISTANT_MODEL: 'gemini-3.5-flash-lite'});
  assert.equal(withConfigured[0], 'gemini-3.5-flash-lite', 'the configured model goes first');
  assert.equal(new Set(withConfigured).size, withConfigured.length, 'and is not repeated later');
});

test('a busy model moves the question to the next free model, and the move is logged', () => {
  assert.match(route, /assistant_model_fallback/, 'the switch is logged');
  assert.match(route, /for \(let index = 1; index < chain\.length && !result\.ok && Date\.now\(\) < deadline/, 'the chain walks only while there is budget and no answer');
  assert.match(route, /assistantModelChain\(\)/, 'the chain is the free list');
});

test('the prompt states the WhatsApp and backup facts without promising a club has them', () => {
  assert.match(prompt, /connect its own WhatsApp number/, 'whatsapp exists');
  assert.match(prompt, /which you cannot see/, 'and the public assistant cannot see a club\'s connection');
  assert.match(prompt, /export a backup of its data and restore it/, 'backup exists');
});

test('the prompt says a failed WhatsApp message is not retried on its own', () => {
  assert.match(prompt, /is not retried automatically/, 'no automatic retry after a failure');
  assert.match(prompt, /only queued after the club approves them/, 'pulse needs approval');
});

test('the public prompt answers feature questions with facts and keeps links in the answer language', () => {
  const ar = buildPublicSystemPrompt('ar');
  const en = buildPublicSystemPrompt('en');
  assert.match(ar, /barcode, QR code, card serial/, 'the prompt knows how check-in works');
  assert.match(ar, /refuses a check-in when the subscription has expired/, 'the prompt knows when entry is refused');
  assert.match(ar, /Never put an English path inside an Arabic answer/, 'links follow the answer language');
  assert.match(ar, /Answer the question that was asked, with the facts below, before pointing anywhere/, 'the answer leads with the facts');
  assert.match(ar, /pricing in Arabic/, 'the pricing page is given per language');
  assert.match(en, /barcode, QR code, card serial/, 'the English prompt carries the same facts');
});
