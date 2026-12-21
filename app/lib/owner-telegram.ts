// Platform-owner alerts on Telegram. Goes to the owner's own chat only, never to clubs.
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the server environment; without them
// it does nothing. Never throws, waits at most 3 seconds, adds nothing to client bundles.
const clean = (value: unknown, max = 80) =>
  String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);

export function ownerAlertText(event: string, detail?: Record<string, unknown>): string {
  const lines = [`GymEG: ${clean(event, 60)}`];
  for (const [key, value] of Object.entries(detail ?? {})) {
    const text = clean(value);
    if (text) lines.push(`${clean(key, 20)}: ${text}`);
  }
  return lines.join('\n');
}

export async function notifyOwnerTelegram(
  event: string,
  detail?: Record<string, unknown>,
  fetcher: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = env.TELEGRAM_CHAT_ID;
  if (!token || !chat) {
    // A missing credential is the one failure that leaves no trace at all, so it is named here:
    // an alert that was never attempted must not look like an alert that was delivered.
    console.warn('[telegram] alert not sent', JSON.stringify({ event: clean(event, 60), reason: 'no-credentials' }));
    return false;
  }
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: ownerAlertText(event, detail), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      console.warn('[telegram] alert refused', JSON.stringify({ event: clean(event, 60), status: response.status }));
      return false;
    }
    // The message id is the only proof an alert reached the owner's chat, so it is recorded:
    // the event name and the id, never the token, the chat id or the text.
    const sent = (await response.json().catch(() => null)) as { result?: { message_id?: number } } | null;
    console.info('[telegram] alert sent', JSON.stringify({ event: clean(event, 60), messageId: sent?.result?.message_id ?? null }));
    return true;
  } catch (error) {
    console.warn('[telegram] alert failed', JSON.stringify({ event: clean(event, 60), error: error instanceof Error ? error.name : 'unknown' }));
    return false;
  }
}

/**
 * Send one exact message body, already written for the owner's phone. Used where the
 * wording is the product's own (an Arabic sentence with a date in it), not a
 * key: value dump. Same token, same timeout, same never-throw rule.
 */
export async function notifyOwnerTelegramText(
  text: string,
  fetcher: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = env.TELEGRAM_CHAT_ID;
  if (!token || !chat) {
    console.warn('[telegram] text not sent', JSON.stringify({ reason: 'no-credentials' }));
    return false;
  }
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      console.warn('[telegram] text refused', JSON.stringify({ status: response.status }));
      return false;
    }
    // The body is the product's own wording and may name a member, so only the id is logged.
    const sent = (await response.json().catch(() => null)) as { result?: { message_id?: number } } | null;
    console.info('[telegram] text sent', JSON.stringify({ messageId: sent?.result?.message_id ?? null }));
    return true;
  } catch (error) {
    console.warn('[telegram] text failed', JSON.stringify({ error: error instanceof Error ? error.name : 'unknown' }));
    return false;
  }
}
