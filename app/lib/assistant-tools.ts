/**
 * The assistant's screen guide (`app/lib/assistant-guide.ts`) is ~86 KB of source: every screen,
 * plan and rule the assistant answers from. Its fallback matcher reads the same data. The console
 * needs neither until a question is actually asked, so they are fetched with the question instead
 * of riding along with the console's first load. One cached promise serves every caller.
 */
export type AssistantTools = {
  guideFor: (typeof import('./assistant-guide'))['guideFor'];
  matchSection: (typeof import('./assistant-fallback'))['matchSection'];
};

let cached: Promise<AssistantTools> | null = null;

export function loadAssistantTools(): Promise<AssistantTools> {
  if (!cached) {
    cached = Promise.all([import('./assistant-guide'), import('./assistant-fallback')]).then(
      ([guide, fallback]) => ({ guideFor: guide.guideFor, matchSection: fallback.matchSection })
    );
  }
  return cached;
}
