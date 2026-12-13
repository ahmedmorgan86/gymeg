// The free models this product may answer with, in the order they are tried.
//
// A free model's daily quota is per model, so when one says "busy" the next free
// model gets the same question instead of the visitor being told to come back
// tomorrow. There is no paid model in this list and no paid fallback anywhere on
// this path: if every free model is spent, the answer is an honest 429.
export const FREE_ASSISTANT_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash',
  'gemini-flash-latest',
] as const;

/** The configured model first (when it is a free one), then the rest of the free chain. */
export function assistantModelChain(env: Record<string, string | undefined> = process.env): string[] {
  const configured = (env.GYMOS_PUBLIC_ASSISTANT_MODEL || env.GYMOS_ASSISTANT_MODEL || '').trim();
  const chain = configured ? [configured, ...FREE_ASSISTANT_MODELS] : [...FREE_ASSISTANT_MODELS];
  return [...new Set(chain)];
}
