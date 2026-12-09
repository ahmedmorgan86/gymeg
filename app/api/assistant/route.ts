import { z } from 'zod';
import { NextResponse } from 'next/server';
import { context } from '../../lib/server-workspace';
import { consumeWithStore, rateLimitStoreFor } from '../../lib/auth-rate-limit';
import { SECTION_IDS } from '../../lib/assistant-guide';
import { askAssistant, type AssistantLang } from '../../lib/assistant';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LIMIT = Math.max(1, Number(process.env.GYMOS_ASSISTANT_DAILY_LIMIT_PER_CLUB || 40) || 40);
const MODEL = process.env.GYMOS_ASSISTANT_MODEL || 'gemini-3.8-flash';

const bodySchema = z
  .object({
    message: z.string().trim().min(1).max(500),
    section: z.enum(SECTION_IDS as [string, ...string[]]).optional(),
    lang: z.enum(['ar', 'en']).default('ar'),
  })
  .strict();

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

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'notConfigured' }, { status: 503 });

  const store = rateLimitStoreFor();
  const quota = await consumeWithStore(
    store === 'local' ? null : store,
    `assistant:${ctx.tenantId}`,
    DAILY_LIMIT,
    DAY_MS,
    Date.now()
  );
  if (!quota.allowed) {
    const response = NextResponse.json({ error: 'dailyLimit' }, { status: 429 });
    response.headers.set('Retry-After', String(quota.retryAfter ?? 3600));
    return response;
  }

  const result = await askAssistant({
    message: parsed.data.message,
    section: parsed.data.section,
    lang: parsed.data.lang as AssistantLang,
    apiKey,
    model: MODEL,
  });

  if (!result.ok) {
    const status = result.reason === 'busy' ? 429 : result.reason === 'empty' ? 502 : 502;
    const response = NextResponse.json({ error: result.reason }, { status });
    if (result.reason === 'busy') response.headers.set('Retry-After', '60');
    return response;
  }

  return NextResponse.json({
    reply: result.reply,
    action: result.section ? { type: 'open', section: result.section } : null,
  });
}
