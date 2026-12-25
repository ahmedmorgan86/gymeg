import { z } from 'zod';
import { NextResponse } from 'next/server';
import { context } from '../../lib/server-workspace';
import { consumeWithStore, rateLimitStoreFor } from '../../lib/auth-rate-limit';
import { SECTION_IDS, replaceSectionIds } from '../../lib/assistant-guide';
import { askAssistant, type AssistantLang } from '../../lib/assistant';
import { asksToAddMember, claimsNavigation, guideAnswer, matchSection, sectionNamedIn, stripPromise } from '../../lib/assistant-fallback';
import { quotaOutcome } from '../../lib/assistant-quota';
import { guardFigureReply } from '../../lib/assistant-numbers';
import { recordAssistantQuestion } from '../../lib/assistant-questions';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LIMIT = Math.max(1, Number(process.env.GYMOS_ASSISTANT_DAILY_LIMIT_PER_CLUB || 40) || 40);
// Same proven default as the public assistant: the free-tier model that answers
// reliably for this project. A club can still pin another one with the env var.
const MODEL = process.env.GYMOS_ASSISTANT_MODEL || 'gemini-3.1-flash-lite';
// One manager must not be able to spend the whole club's day. The per-person
// bucket sits under the club cap, so the club keeps a ceiling of its own.
const DAILY_LIMIT_PER_USER = Math.max(1, Number(process.env.GYMOS_ASSISTANT_DAILY_LIMIT_PER_USER || 15) || 15);

const bodySchema = z
  .object({
    message: z.string().trim().min(1).max(500),
    section: z.enum(SECTION_IDS as [string, ...string[]]).optional(),
    lang: z.enum(['ar', 'en']).default('ar'),
  })
  .strict();

/**
 * The action the panel runs after the answer. A screen is the destination; when the question
 * asked for a member to be added, the form opens on that screen too, so the member lands on the
 * job they asked for instead of hunting for the button.
 */
function assistantAction(section: string | undefined, message: string) {
  if (!section) return null;
  const modal = section === 'memberConsole' && asksToAddMember(message) ? 'member' : undefined;
  return modal ? { type: 'open' as const, section, modal } : { type: 'open' as const, section };
}

/**
 * A capped or rate-limited question is not a dead end. The member still gets the screen guide's
 * answer and the panel still gets a screen to open; the reason travels in a header so the panel can
 * say it plainly instead of showing the red line the owner called "كله مشاكل و مش تفاعلي" (10 Dec).
 */
function degradedAnswer(
  message: string,
  lang: AssistantLang,
  section: string | undefined,
  reason: 'person' | 'club' | 'busy',
  retryAfter: number | undefined,
  tenantId: string,
) {
  const fallback = guideAnswer(message, lang, section);
  void recordAssistantQuestion(tenantId, fallback.section ?? null, lang);
  const response = NextResponse.json({
    reply: replaceSectionIds(fallback.reply, lang),
    action: assistantAction(fallback.section, message),
    source: 'guide',
  });
  response.headers.set('x-assistant-degraded', reason);
  if (reason === 'person' || reason === 'club') response.headers.set('x-assistant-quota', reason);
  if (retryAfter) response.headers.set('Retry-After', String(retryAfter));
  return response;
}

export async function POST(request: Request) {
  if (process.env.GYMOS_ASSISTANT !== '1') {
    return NextResponse.json({ error: 'notEnabled' }, { status: 503 });
  }
  // Who is calling comes before what they sent: an anonymous request must not be able to tell a
  // malformed body (400) from a well-formed one.
  const ctx = await context();
  if (!ctx) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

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

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'notConfigured' }, { status: 503 });

  const lang = parsed.data.lang as AssistantLang;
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
    console.warn('[assistant] daily cap reached for this person; answering from the guide');
    return degradedAnswer(parsed.data.message, lang, parsed.data.section, 'person', person.retryAfter, ctx.tenantId);
  }
  const counter = quotaOutcome(quota);
  if (counter.state === 'outage') {
    // Our counter store is down. That is not the member's daily cap, and it is
    // not a reason to refuse a question: answer from the guide and say so in
    // the log, so nobody reads a cap that never happened.
    console.warn('[assistant] counter store outage; answering from the guide without a counted question');
    const fallback = guideAnswer(parsed.data.message, lang, parsed.data.section);
    void recordAssistantQuestion(ctx.tenantId, fallback.section ?? null, lang);
    const response = NextResponse.json({
      reply: replaceSectionIds(fallback.reply, lang),
      action: assistantAction(fallback.section, parsed.data.message),
      source: 'guide',
    });
    response.headers.set('x-assistant-quota', 'outage');
    return response;
  }
  if (counter.state === 'limit') {
    console.warn('[assistant] daily cap reached for this club; answering from the guide');
    return degradedAnswer(parsed.data.message, lang, parsed.data.section, 'club', counter.retryAfter, ctx.tenantId);
  }

  const result = await askAssistant({
    message: parsed.data.message,
    section: parsed.data.section,
    lang,
    apiKey,
    model: MODEL,
  });

  // The model being slow, busy or empty is not the member's problem, and it is
  // not a dead end: the same screen guide answers, and the panel gets a page to
  // open. The reason goes to the server log so the next occurrence is read, not
  // guessed at.
  if (!result.ok) {
    if (result.reason === 'busy') {
      console.warn('[assistant] model busy; answering from the guide');
      return degradedAnswer(parsed.data.message, lang, parsed.data.section, 'busy', 60, ctx.tenantId);
    }
    const fallback = guideAnswer(parsed.data.message, lang, parsed.data.section);
    console.warn(`[assistant] model failed (${result.reason}); answered from the guide (${fallback.section ?? 'no section'})`);
    void recordAssistantQuestion(ctx.tenantId, fallback.section ?? null, lang);
    return NextResponse.json({
      reply: fallback.reply,
      action: assistantAction(fallback.section, parsed.data.message),
      source: 'guide',
    });
  }

  let reply = result.reply;
  let section = result.section;
  let source: 'model' | 'guide' = 'model';

  // The panel opens the screen itself once the member has read the answer, so a
  // sentence that promises the move is still a lie in the answer's own words:
  // strip it and keep the section as the panel's destination.
  if (claimsNavigation(reply)) {
    const named = sectionNamedIn(reply, lang) ?? matchSection(parsed.data.message, lang);
    if (!section && named) section = named;
    const kept = stripPromise(reply);
    if (kept) {
      reply = kept;
    } else {
      const fallback = guideAnswer(parsed.data.message, lang, parsed.data.section);
      reply = fallback.reply;
      if (!section) section = fallback.section;
      source = 'guide';
    }
  }

  // A screen the question itself names wins over the model's guess. The panel
  // opens the destination as part of answering, so it has to be the screen the
  // member asked for even when the model answered about something else.
  const said = matchSection(parsed.data.message, lang);
  if (said) section = said;

  // A figure in the answer is the model's own arithmetic: this assistant has no data function, so the
  // reply is replaced by the guide's answer, and by a safe line when the guide cannot answer either.
  const guarded = guardFigureReply({
    reply,
    lang,
    guideReply: () => guideAnswer(parsed.data.message, lang, parsed.data.section),
  });
  if (guarded.replaced) {
    reply = guarded.reply;
    if (guarded.section && !section) section = guarded.section;
    source = 'guide';
    console.warn(
      `[assistant] reply stated a figure; answered from the ${guarded.failed ? 'safe line' : 'guide (' + (guarded.section ?? 'no section') + ')'}`,
    );
  }

  return NextResponse.json({
    // The id never reaches the member: the panel opens the screen itself, and the answer speaks
    // the screen's own name.
    reply: replaceSectionIds(reply, lang),
    action: assistantAction(section, parsed.data.message),
    source,
  });
}
