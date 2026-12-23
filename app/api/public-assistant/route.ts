import { createHash } from 'node:crypto';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { consumeWithStore, rateLimitStoreFor } from '../../lib/auth-rate-limit';
import { quotaOutcome } from '../../lib/assistant-quota';
import { requestClientIp } from '../../lib/request-origin';
import { askAssistant, redactText, type AssistantLang } from '../../lib/assistant';
import { buildPublicSystemPrompt, localiseCurrency, localisePlanNames } from '../../lib/public-assistant';
import { publishedPlans } from '../../lib/public-plans';
import { verifiedFigureReply } from '../../lib/public-assistant';
import { assistantModelChain } from '../../lib/assistant-models';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
// Per visitor address, per day. Small on purpose: this endpoint is public and
// runs on the free model tier.
const DAILY_LIMIT = Math.max(1, Number(process.env.GYMOS_PUBLIC_ASSISTANT_DAILY_LIMIT || 15) || 15);
// Wall clock this route may spend on the model, retries included. maxDuration is
// 30s, so this leaves room to serialise the answer and still respond.
const TOTAL_BUDGET_MS = 20000;
const MODEL = process.env.GYMOS_PUBLIC_ASSISTANT_MODEL || process.env.GYMOS_ASSISTANT_MODEL || 'gemini-3.1-flash-lite';

const CAP_AR = 'وصلت للحد اليومي لأسئلة المساعد. تقدر ترجع بكرة، أو تراسل الدعم من صفحة طلبات الدعم.';
const CAP_EN = 'You have reached the assistant daily limit. Come back tomorrow, or contact support from the support requests page.';

const bodySchema = z
  .object({
    message: z.string().trim().min(1).max(300),
    lang: z.enum(['ar', 'en']).default('ar'),
  })
  .strict();

/** Hash the visitor address so no raw IP is ever stored or logged. */
// The address comes from the shared helper, never from a header read here: a
// caller can rotate x-forwarded-for, and the helper only trusts it when the
// platform has opted in with GYMEG_TRUST_PROXY_IP=1.
function visitorKey(request: Request): string {
  const address = requestClientIp(request);
  return createHash('sha256').update('gymeg-public-assistant:' + address).digest('hex').slice(0, 32);
}

export async function POST(request: Request) {
  if (process.env.GYMOS_PUBLIC_ASSISTANT !== '1') {
    return NextResponse.json({ error: 'notEnabled' }, { status: 503 });
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return NextResponse.json({ error: 'invalid' }, { status: 415 });
  }

  const raw = await request.text();
  if (raw.length > 2048) return NextResponse.json({ error: 'limit' }, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'notConfigured' }, { status: 503 });

  const lang = parsed.data.lang as AssistantLang;
  const store = rateLimitStoreFor();
  const quota = await consumeWithStore(
    store === 'local' ? null : store,
    `public-assistant:${visitorKey(request)}`,
    DAILY_LIMIT,
    DAY_MS,
    Date.now()
  );
  const counter = quotaOutcome(quota);
  if (counter.state === 'outage') {
    // The counter store is down: say that, in plain words, and never present it
    // as the visitor's daily cap. Logged so the two paths can be told apart.
    console.warn('[public-assistant] counter store outage; refusing with 503, not a cap message');
    const response = NextResponse.json(
      {
        error: 'quotaOutage',
        message:
          lang === 'ar'
            ? 'تعذر التحقق من الحد اليومي حاليًا. حاول بعد قليل.'
            : 'We could not check the daily limit just now. Please try again shortly.',
      },
      { status: 503 }
    );
    response.headers.set('Retry-After', String(counter.retryAfter));
    return response;
  }
  if (counter.state === 'limit') {
    console.warn('[public-assistant] daily cap reached for this visitor');
    const response = NextResponse.json(
      { error: 'dailyLimit', message: lang === 'ar' ? CAP_AR : CAP_EN },
      { status: 429 }
    );
    response.headers.set('Retry-After', String(counter.retryAfter));
    return response;
  }

  const message = redactText(parsed.data.message);
  // The catalogue the pricing page reads, at request time. It never throws: with no
    // catalogue the prompt forbids a number instead of inventing one.
    const plans = await publishedPlans();
    const systemPrompt = buildPublicSystemPrompt(lang, plans);
  // One overall deadline, well inside maxDuration above, and every attempt and
  // retry spends from it instead of adding to it. Three calls of 8s in series,
  // each of which could retry once internally, was up to 48s of waiting behind a
  // 30s ceiling: the function was killed before it could answer.
  const ATTEMPT_MS = 8000;
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  // Free models only, in order. A model that answers "busy" has spent its own daily
  // quota, so the next free model gets the question; a soft failure gets one retry on
  // the same model first. Every attempt spends from the same deadline, so the chain
  // cannot run past the budget, and every move is logged rather than silent.
  const chain = assistantModelChain();
  let result = await askAssistant({ message, lang, apiKey, model: chain[0], systemPrompt, timeoutMs: ATTEMPT_MS, deadline });
  if (!result.ok && result.reason !== 'busy') {
    result = await askAssistant({ message, lang, apiKey, model: chain[0], systemPrompt, timeoutMs: ATTEMPT_MS, deadline });
  }
  for (let index = 1; index < chain.length && !result.ok && Date.now() < deadline; index += 1) {
    console.warn('assistant_model_fallback', JSON.stringify({ from: chain[index - 1], to: chain[index], reason: result.ok ? 'ok' : result.reason }));
    result = await askAssistant({ message, lang, apiKey, model: chain[index], systemPrompt, timeoutMs: ATTEMPT_MS, deadline });
  }

  if (!result.ok) {
    // Never answer a soft failure with 5xx: the edge turns an origin 502 into
    // its own error page and the visitor loses the explanation.
    const status = result.reason === 'busy' ? 429 : 503;
    const response = NextResponse.json(
      {
        error: result.reason,
        message:
          lang === 'ar'
            ? 'المساعد مشغول دلوقتي ومش قادر يجاوب. جرّب تاني بعد شوية، أو ابعت سؤالك من صفحة طلبات الدعم.'
            : 'The assistant is busy and cannot answer right now. Try again in a moment, or send your question from the support requests page.',
      },
      { status }
    );
    response.headers.set('Retry-After', result.reason === 'busy' ? '60' : '20');
    return response;
  }

  // A figure the catalogue does not publish is not the model's to state: the answer becomes the
  // catalogue line instead, and a check that cannot run becomes a line that states no figure.
  const verified = verifiedFigureReply({ reply: result.reply, lang, plans });
  if (verified.replaced) {
    console.warn(
      `[public-assistant] reply carried an unpublished figure; answered from the ${verified.failed ? 'safe line' : 'catalogue'}`,
    );
  }
  // The figures are verified above; the plan names are named in the language of the answer here, so an
  // Arabic reply cannot call a plan Basic while the pricing page beside it reads الأساسية.
  return NextResponse.json({ reply: localiseCurrency(localisePlanNames(verified.reply, lang), lang) });
}
