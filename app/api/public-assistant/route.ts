import { createHash } from 'node:crypto';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { consumeWithStore, rateLimitStoreFor } from '../../lib/auth-rate-limit';
import { askAssistant, redactText, type AssistantLang } from '../../lib/assistant';
import { buildPublicSystemPrompt } from '../../lib/public-assistant';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
// Per visitor address, per day. Small on purpose: this endpoint is public and
// runs on the free model tier.
const DAILY_LIMIT = Math.max(1, Number(process.env.GYMOS_PUBLIC_ASSISTANT_DAILY_LIMIT || 15) || 15);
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
function visitorKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const address = forwarded.split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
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
  if (!quota.allowed) {
    const response = NextResponse.json(
      { error: 'dailyLimit', message: lang === 'ar' ? CAP_AR : CAP_EN },
      { status: 429 }
    );
    response.headers.set('Retry-After', String(quota.retryAfter ?? 3600));
    return response;
  }

  const result = await askAssistant({
    message: redactText(parsed.data.message),
    lang,
    apiKey,
    model: MODEL,
    systemPrompt: buildPublicSystemPrompt(lang),
  });

  if (!result.ok) {
    const status = result.reason === 'busy' ? 429 : 502;
    const response = NextResponse.json({ error: result.reason }, { status });
    if (result.reason === 'busy') response.headers.set('Retry-After', '60');
    return response;
  }

  return NextResponse.json({ reply: result.reply });
}
