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
  if (!token || !chat) return false;
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: ownerAlertText(event, detail), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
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
  if (!token || !chat) return false;
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
