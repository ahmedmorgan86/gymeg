import { z } from 'zod';
import { NextResponse } from 'next/server';
import { context } from '../../lib/server-workspace';
import { consumeWithStore, rateLimitStoreFor } from '../../lib/auth-rate-limit';
import { SECTION_IDS } from '../../lib/assistant-guide';
import { askAssistant, type AssistantLang } from '../../lib/assistant';
import { assistantModelChain } from '../../lib/assistant-models';
import { composeAssistantReply, type GuideReason } from '../../lib/assistant-reply';
import { quotaOutcome } from '../../lib/assistant-quota';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LIMIT = Math.max(1, Number(process.env.GYMOS_ASSISTANT_DAILY_LIMIT_PER_CLUB || 40) || 40);
// One manager must not be able to spend the whole club's day. The per-person
// bucket sits under the club cap, so the club keeps a ceiling of its own.
const DAILY_LIMIT_PER_USER = Math.max(1, Number(process.env.GYMOS_ASSISTANT_DAILY_LIMIT_PER_USER || 15) || 15);
// Wall clock this route may spend on the model, retries included. maxDuration is
// 30s, so this leaves room to write the answer and still respond inside it.
const TOTAL_BUDGET_MS = 20000;
const ATTEMPT_MS = 8000;

const bodySchema = z
  .object({
    message: z.string().trim().min(1).max(500),
    section: z.enum(SECTION_IDS as [string, ...string[]]).optional(),
    lang: z.enum(['ar', 'en']).default('ar'),
  })
  .strict();

/**
 * The answer, whichever way it was produced: the model when a free one is
 * available, the screen guide otherwise. A cap or a busy model changes where the
 * answer comes from, never whether the member gets one.
 */
function answer(
  body: { message: string; section?: string; lang: AssistantLang },
  reply: ReturnType<typeof composeAssistantReply>,
  quotaHeader?: string
) {
  const response = NextResponse.json({
    reply: reply.reply,
    action: reply.section ? { type: 'open', section: reply.section } : null,
    source: reply.source,
    ...(reply.notice ? { notice: reply.notice } : {}),
  });
  if (quotaHeader) response.headers.set('x-assistant-quota', quotaHeader);
  return response;
}

export async function POST(request: Request) {
  if (process.env.GYMOS_ASSISTANT !== '1') {
    return NextResponse.json({ error: 'notEnabled' }, { status: 503 });
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return NextResponse.json({ error: 'invalid' }, { status: 415 });
  }

  const raw = await request.text();
  if (raw.length > 4096) return NextResponse.json({ error: 'limit' }, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });

  const ctx = await context();
  if (!ctx) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const lang = parsed.data.lang as AssistantLang;
  const question = { message: parsed.data.message, section: parsed.data.section, lang };
  const store = rateLimitStoreFor();
  const quota = await consumeWithStore(
    store === 'local' ? null : store,
    `assistant:${ctx.tenantId}`,
    DAILY_LIMIT,
    DAY_MS,
    Date.now()
  );
  const perUser = await consumeWithStore(
    store === 'local' ? null : store,
    `assistant:user:${ctx.tenantId}:${ctx.user.userId}`,
    DAILY_LIMIT_PER_USER,
    DAY_MS,
    Date.now()
  );
  const person = quotaOutcome(perUser);
  if (person.state === 'limit') {
    // The cap is on model questions, not on the member's answers: the guide is
    // free, so it answers and the reason is said in plain words.
    console.warn('[assistant] daily cap reached for this person; answering from the guide');
    return answer(question, composeAssistantReply({ ...question, model: null, guideReason: 'cap' }), 'person');
  }
  const counter = quotaOutcome(quota);
  if (counter.state === 'outage') {
    // Our counter store is down. That is not the member's daily cap, and it is
    // not a reason to refuse a question: answer from the guide and say so in
    // the log, so nobody reads a cap that never happened.
    console.warn('[assistant] counter store outage; answering from the guide without a counted question');
    return answer(question, composeAssistantReply({ ...question, model: null, guideReason: 'unavailable' }), 'outage');
  }
  if (counter.state === 'limit') {
    console.warn('[assistant] daily cap reached for this club; answering from the guide');
    return answer(question, composeAssistantReply({ ...question, model: null, guideReason: 'cap' }), 'club');
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // The guide needs no key. A missing key is our fault, not a dead end.
    console.warn('[assistant] GEMINI_API_KEY is not set; answering from the guide');
    return answer(question, composeAssistantReply({ ...question, model: null, guideReason: 'unavailable' }), 'unconfigured');
  }

  // Free models only, in the same order the public assistant walks. A model that
  // answers "busy" has spent its own daily quota, so the next free model gets the
  // question instead of the member being told to come back tomorrow.
  const chain = assistantModelChain();
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let result = await askAssistant({
    message: parsed.data.message,
    section: parsed.data.section,
    lang,
    apiKey,
    model: chain[0],
    timeoutMs: ATTEMPT_MS,
    deadline,
  });
  for (let index = 1; index < chain.length && !result.ok && Date.now() < deadline; index += 1) {
    console.warn(
      '[assistant] model fallback',
      JSON.stringify({ from: chain[index - 1], to: chain[index], reason: result.ok ? 'ok' : result.reason })
    );
    result = await askAssistant({
      message: parsed.data.message,
      section: parsed.data.section,
      lang,
      apiKey,
      model: chain[index],
      timeoutMs: ATTEMPT_MS,
      deadline,
    });
  }

  if (!result.ok) {
    // The model being slow, busy or empty is not the member's problem and not a
    // dead end: the same screen guide answers, and the panel gets a page to open.
    const reason: GuideReason = result.reason === 'busy' ? 'busy' : 'unavailable';
    console.warn(`[assistant] model failed (${result.reason}); answered from the guide`);
    return answer(question, composeAssistantReply({ ...question, model: null, guideReason: reason }), 'model-down');
  }

  return answer(question, composeAssistantReply({ ...question, model: result }));
}
