// Score the assistant against the questions in questions.jsonl.
//
//   node tests/assistant-eval/run.mjs --limit 10          # a smoke run first
//   node tests/assistant-eval/run.mjs                     # every question, in batches
//   node tests/assistant-eval/run.mjs --topic pricing --delay 4000
//
// It calls the same model the site calls, with the same system prompt the public
// route builds, so a pass here means the assistant answers, not that a mock does.
// No paid fallback: when the free quota answers 429 the run stops and says so.
//
// The API key is never printed and never written: pass --key-file (a file the vault
// wrote) or set GEMINI_API_KEY.
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';

registerHooks({resolve(s, c, n) { try { return n(s, c); } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND' && s.startsWith('.') && !/\.[a-z]+$/i.test(s)) return n(s + '.ts', c); throw e; } }});
const {buildPublicSystemPrompt} = await import('../../app/lib/public-assistant.ts');
const {assistantModelChain} = await import('../../app/lib/assistant-models.ts');

const args = process.argv.slice(2);
const flag = (name, fallback = '') => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const limit = Number(flag('limit', '0')) || Infinity;
const only = flag('topic');
const batch = Math.max(1, Number(flag('batch', '20')));
const delay = Math.max(0, Number(flag('delay', '3000')));
// The same free chain the route walks: when one model's daily quota is spent the
// next free one answers, and the switch is printed rather than hidden.
const chain = flag('model', '') ? [flag('model', '')] : assistantModelChain();
const pricingUrl = flag('pricing-url', 'https://gymeg.com/pricing');

const keyFile = flag('key-file');
const apiKey = keyFile ? readFileSync(keyFile, 'utf8').trim() : (process.env.GEMINI_API_KEY || '').trim();
if (!apiKey) {
  console.error('No key. Pass --key-file <path> (written by the vault) or set GEMINI_API_KEY.');
  process.exit(2);
}

/** The published plans, read from the live page so an old number cannot pass. */
async function livePlans() {
  try {
    const response = await fetch(pricingUrl, {signal: AbortSignal.timeout(20000)});
    const html = await response.text();
    const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if (!block) return {};
    const data = JSON.parse(block[1].replaceAll('\\u003c', '<'));
    const offers = Array.isArray(data.offers) ? data.offers : [data.offers].filter(Boolean);
    const plans = {};
    for (const offer of offers) if (offer?.name && offer?.price) plans[offer.name] = {price: String(offer.price), currency: offer.priceCurrency || '', id: String(offer.name).toLowerCase()};
    return plans;
  } catch {
    return {};
  }
}

const questions = readFileSync(new URL('./questions.jsonl', import.meta.url), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line))
  .filter((q) => !only || q.topic === only)
  .slice(0, limit);

if (!questions.length) {
  console.error('No questions matched.');
  process.exit(2);
}

const plans = await livePlans();
const planNames = Object.keys(plans);
if (!planNames.length) console.log('note: the live pricing page returned no offers; price questions will be skipped, not passed');
else console.log(`pricing read live from ${pricingUrl}: ${planNames.map((n) => `${n} ${plans[n].price} ${plans[n].currency}`).join(', ')}`);

// The prompt the route builds: the published plans, read from the live page above, in
// the shape publishedPlans() returns. An empty list exercises the no-catalogue path.
const catalogue = planNames.map((name) => ({
  id: plans[name].id,
  name,
  currency: plans[name].currency,
  monthlyMinor: Math.round(Number(plans[name].price) * 100),
  // The page's structured data carries the monthly figure only, so the year stays
  // unknown here rather than being multiplied into a number nobody published.
  annualMinor: 0,
  limits: {branches: 0, members: 0, staff: 0},
  features: {sms: false, pulse: false, whatsappAutomation: false, gates: false},
}));
const fill = (text) => text.replace(/\{\{price:([^}:]+)\}\}/g, (_m, name) => plans[name]?.price ?? '');
const needsPrice = (q) => /\{\{price:/.test(q.expect ?? '') && !planNames.length;

async function ask(question) {
  for (const model of chain) {
    const answer = await askWith(question, model);
    if (!answer.quota) return answer;
    console.log(`  ${model} is out of quota, moving to the next free model`);
  }
  return {quota: true};
}

async function askWith(question, model) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      systemInstruction: {parts: [{text: buildPublicSystemPrompt(question.lang === 'en' ? 'en' : 'ar', catalogue)}]},
      
      contents: [{role: 'user', parts: [{text: question.q}]}],
      generationConfig: {temperature: 0.2, maxOutputTokens: 400},
    }),
    signal: AbortSignal.timeout(45000),
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 429 || /quota|RESOURCE_EXHAUSTED/i.test(JSON.stringify(body))) return {quota: true};
  if (!response.ok) return {error: `HTTP ${response.status}: ${JSON.stringify(body).slice(0, 200)}`};
  const text = (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
  return {reply: text};
}

const results = [];
let quotaHit = false;
for (let index = 0; index < questions.length; index += 1) {
  const question = questions[index];
  if (needsPrice(question)) { results.push({...question, status: 'skipped', reply: ''}); continue; }
  const answer = await ask(question);
  if (answer.quota) { quotaHit = true; console.log(`\nstopped at question ${index + 1}: the free quota answered 429. Re-run the same command tomorrow to continue.`); break; }
  if (answer.error) { results.push({...question, status: 'error', reply: answer.error}); }
  else {
    const expected = fill(question.expect ?? '');
    const ok = expected ? new RegExp(expected, 'i').test(answer.reply) : true;
    results.push({...question, status: ok ? 'pass' : 'fail', reply: answer.reply});
  }
  if ((index + 1) % batch === 0 && index + 1 < questions.length) {
    console.log(`... ${index + 1}/${questions.length} done`);
    await new Promise((r) => setTimeout(r, delay));
  }
}

const scored = results.filter((r) => r.status === 'pass' || r.status === 'fail');
const passed = scored.filter((r) => r.status === 'pass').length;
const rate = scored.length ? Math.round((passed / scored.length) * 1000) / 10 : 0;
console.log(`\n${passed}/${scored.length} passed (${rate}%)${results.some((r) => r.status === 'skipped') ? `, ${results.filter((r) => r.status === 'skipped').length} skipped` : ''}`);

const topics = [...new Set(results.map((r) => r.topic))].sort();
for (const topic of topics) {
  const cells = scored.filter((r) => r.topic === topic);
  if (!cells.length) continue;
  const good = cells.filter((r) => r.status === 'pass').length;
  console.log(`  ${topic}: ${good}/${cells.length} (${Math.round((good / cells.length) * 100)}%)`);
}

const failures = results.filter((r) => r.status === 'fail' || r.status === 'error');
if (failures.length) {
  console.log('\nfailed:');
  for (const failure of failures) console.log(`- [${failure.topic}] ${failure.q}\n  expected /${fill(failure.expect ?? '')}/i\n  actual: ${failure.reply.slice(0, 400)}`);
}

process.exit(quotaHit || failures.length ? 1 : 0);
