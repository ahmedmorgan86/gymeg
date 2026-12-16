/**
 * Inbound WhatsApp router: the class of a message decides which reply path runs, and an
 * uncertain class goes to a person instead of to a machine.
 *
 * Nothing here calls a model or the network. The club line's rule is zero paid AI (see the
 * comment on the wpp-webhook route), so the class is a weighted phrase match over normalized
 * Egyptian-Arabic and English text, and the confidence is a function of the evidence the match
 * actually found rather than a number anyone typed. See docs/whatsapp-router.md.
 */

export const ROUTER_INTENTS = ['sales', 'support', 'booking', 'other'] as const;
export type RouterIntent = (typeof ROUTER_INTENTS)[number];

/** Where a classified message goes. 'human' means the thread is handed to a person, not answered. */
export type RouterPath = 'sales' | 'support' | 'booking' | 'human';

/** Below this the thread goes to a person. 0.7 is the club owner's own number. */
export const HUMAN_THRESHOLD = 0.7;

export type RouterDecision = {
  intent: RouterIntent;
  confidence: number;
  path: RouterPath;
  toHuman: boolean;
  /** A greeting: still handed to a person, but the club's welcome text may go first. */
  greeting: boolean;
  scores: Record<RouterIntent, number>;
  matched: string[];
  /** Why this message is for a person and not for a rule. Empty when a rule may answer. */
  handoff: string[];
};

type Signals = Array<[signal: string, weight: number]>;

/**
 * Weighted signals per class. A multi-word phrase carries the most weight because it is the
 * hardest thing to say by accident; a bare noun carries little. Weights are deliberately small
 * integers so a reader can add them up by eye.
 */
const SIGNALS: Record<'sales' | 'support' | 'booking', Signals> = {
  sales: [
    ['بكام', 3],
    ['عايز اشترك', 3],
    ['عايزه اشترك', 3],
    ['محتاج اشترك', 3],
    ['ممكن اشترك', 3],
    ['الشهر بكام', 3],
    ['دفع كام', 3],
    ['السعر', 3],
    ['اسعار', 3],
    ['سعر', 2],
    ['بسعر', 2],
    ['اشتراك', 3],
    ['اشترك', 3],
    ['باقات', 3],
    ['باقه', 2],
    ['العروض', 3],
    ['عرض', 2],
    ['خصم', 3],
    ['تخفيض', 3],
    ['تجربه مجانيه', 3],
    ['تجربة مجانية', 3],
    ['تجربه', 1],
    ['تريال', 3],
    ['عضويه', 2],
    ['price', 3],
    ['pricing', 3],
    ['how much', 3],
    ['subscribe', 3],
    ['subscription', 3],
    ['discount', 3],
    ['offer', 2],
    ['trial', 2],
    ['membership', 2],
    ['fees', 2],
    ['fee', 2],
  ],
  support: [
    ['مش شغال', 3],
    ['مش بيفتح', 3],
    ['مش بيعمل', 2],
    ['مش بترد', 2],
    ['مش قادر ادخل', 3],
    ['مش عارف ادخل', 3],
    ['مش راضي يدخل', 3],
    ['مش عارف استخدم', 3],
    ['مش بيبعت كود', 3],
    ['مفيش كود', 3],
    ['بعتلي كود', 2],
    ['تسجيل الدخول', 3],
    ['فاتوره غلط', 3],
    ['حسبتوا غلط', 3],
    ['عطلان', 3],
    ['عطل', 3],
    ['باظ', 2],
    ['واقف', 2],
    ['مشكله في الدفع', 3],
    ['مشكلتي في الدفع', 3],
    ['مش عارف ادفع', 3],
    ['مشكلتي', 2],
    ['مشكله', 2],
    ['مشاكل', 2],
    ['نسيت', 2],
    ['خطا', 2],
    ['بطيء', 2],
    ['بيقطع', 2],
    ['مش بيوصل', 2],
    ['الفاتوره', 2],
    ['التطبيق', 1],
    ['الموقع', 1],
    ['دعم', 2],
    ['not working', 3],
    ['error', 3],
    ['bug', 3],
    ['crash', 3],
    ['problem', 2],
    ['issue', 2],
    ['support', 2],
    ['login', 2],
    ['slow', 2],
  ],
  booking: [
    ['عايز احجز', 3],
    ['ممكن احجز', 3],
    ['عايزه احجز', 3],
    ['احجز لي', 3],
    ['احجزلي', 3],
    ['احجز', 3],
    ['احجزي', 3],
    ['حجز', 3],
    ['ميعاد بكره', 3],
    ['موعد', 3],
    ['ميعاد', 3],
    ['مواعيد', 1],
    ['حصه', 2],
    ['حصص', 2],
    ['كلاس', 2],
    ['كلاسات', 2],
    ['كوتش', 2],
    ['مدرب', 2],
    ['ترينر', 2],
    ['سباحه', 2],
    ['ساونا', 1],
    ['بوكسينج', 2],
    ['زومبا', 2],
    ['booking', 3],
    ['appointment', 3],
    ['reserve', 3],
    ['reservation', 3],
    ['book', 3],
    ['class', 2],
    ['trainer', 2],
    ['slot', 2],
    ['schedule', 1],
  ],
};

/**
 * A refusal is not a question: "مش عايز اشترك" carries the sales vocabulary and must not be
 * answered with a price. It goes to a person like any other message the router cannot place.
 */
const DECLINE = /(مش عايز|مش عاوزه|مش مهتم|مش عايزه|لا شكرا|بلاش|الغاء|الغي|ألغى|توقف|stop)/i;

/**
 * Messages that are not about the club at all, and must never be answered by a template.
 *
 * A real member wrote "ممكن تبعتلي باسورد شاهد" to the club line on 16 Dec: شاهد is a streaming
 * service, and the message was a personal request to Ahmed, not a support question. The support
 * list carried "باسورد" as evidence, so the router scored it support 0.78 and sent a GymEG
 * template. Credential words are not support evidence; they are a reason to fetch a person.
 *
 * Three groups, each a reason on its own: another service's account, money, and a request to be
 * sent a password or a code. A forgotten password ("نسيت الباسورد ومش قادر ادخل") is still an app
 * problem, so a credential word only hands off when it comes with a request to send one.
 */
const CREDENTIAL_WORDS = ['باسورد','باسوورد','كلمه السر','كلمه سر','password','passcode','otp','كود التحقق','verification code'];
const REQUEST_WORDS = ['ابعتلي','تبعتلي','بعتلي','هاتلي','هات','ارسللي','ممكن','عايز','عايزه','محتاج','قولي'];
const OTHER_SERVICE_WORDS = ['نتفليكس','netflix','شاهد vip','spotify','سبوتيفاي','يوتيوب بريميوم','youtube premium','ديزني','disney plus'];
const MONEY_WORDS = ['سلفني','قرض','تحويل فلوس','فودافون كاش','انستاباي','instapay','حساب البنك','فيزا','credit card'];

/** The phrases in `words` that the text carries, for the audit line. Never the message itself. */
function phraseHits(text: string, words: string[]): string[] {
  return words.filter((word) => signalHits(text, word));
}

/** Why a message is for a person rather than a rule. Empty when the router may answer. */
export function handoffSignals(raw: string): string[] {
  const text = normalizeInboundText(raw);
  if (!text) return [];
  const hits: string[] = [];
  hits.push(...phraseHits(text, OTHER_SERVICE_WORDS));
  hits.push(...phraseHits(text, MONEY_WORDS));
  const credentials = phraseHits(text, CREDENTIAL_WORDS);
  if (credentials.length && phraseHits(text, REQUEST_WORDS).length) hits.push(...credentials);
  return hits;
}

/**
 * Greeting vocabulary, and the words that may travel with it. "السلام عليكم" is the first message
 * of a new customer in Egypt, not a question to classify: it is handed to a person, but the club's
 * welcome text still goes out first (see docs/whatsapp-router.md).
 */
const GREETING_CORE = new Set(['سلام','السلام','صباح','مساء','اهلا','مرحبا','هاي','هالو','hi','hello','hey','ازيك','ازيكم']);
const GREETING_WORDS = new Set([
  ...GREETING_CORE,
  'عليكم','ورحمه','الله','وبركاته','الخير','النور','الخيرات','وسهلا','سهلا','مرحبتين',
  'good','morning','evening','afternoon','يا','باشا','استاذ','فندم','جماعه','جميعا',
]);

/**
 * People stretch letters: "هااااااااي", "Hiiiiiiiii". A greeting is still a greeting, so a run of
 * the same letter collapses to one before the greeting check. This is deliberately not applied to
 * the intent scoring, where a collapsed run could change what counts as evidence.
 */
export function collapseElongation(text: string): string {
  return text.replace(/(\p{L})\1{2,}/gu, '$1');
}

/** True only for a message that is nothing but a greeting. */
export function isGreeting(raw: string): boolean {
  const text = collapseElongation(normalizeInboundText(raw));
  if (!text) return false;
  const words = text.split(' ');
  if (!words.some((word) => GREETING_CORE.has(word))) return false;
  return words.every((word) => GREETING_WORDS.has(word));
}

/** Arabic text as people actually type it: no harakat, one alef, one yaa, ASCII digits. */
export function normalizeInboundText(raw: string): string {
  return String(raw ?? '')
    .normalize('NFKC')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Arabic attaches its prepositions and articles to the word, so a phrase is matched anywhere it
 * appears. Latin words are matched whole: 'plan' must not fire inside 'plane'.
 */
function signalHits(text: string, signal: string): boolean {
  const needle = normalizeInboundText(signal);
  if (!needle) return false;
  if (/^[a-z0-9 ]+$/.test(needle)) return new RegExp(`(^|\\s)${escapeRe(needle)}(\\s|$)`).test(text);
  return text.includes(needle);
}

/**
 * Confidence is two things multiplied: how much of the evidence points at one class, and how
 * much evidence there is at all. One weak word alone lands near 0.4 and goes to a person; three
 * words that agree land above 0.9. A tie between two classes is never confident.
 */
export function confidenceFromScores(scores: Record<RouterIntent, number>): number {
  const values = ROUTER_INTENTS.map((intent) => scores[intent]);
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return 0;
  const sorted = values.slice().sort((a, b) => b - a);
  const share = sorted[0] / total;
  const evidence = 1 - Math.exp(-sorted[0] / 2);
  return Math.round(share * evidence * 100) / 100;
}

/** Classify one inbound message. Pure: same text in, same decision out. */
export function routeInbound(raw: string): RouterDecision {
  const text = normalizeInboundText(raw);
  const scores: Record<RouterIntent, number> = { sales: 0, support: 0, booking: 0, other: 0 };
  const matched: string[] = [];

  if (text && !DECLINE.test(text)) {
    for (const intent of ['sales', 'support', 'booking'] as const) {
      for (const [signal, weight] of SIGNALS[intent]) {
        if (signalHits(text, signal)) {
          scores[intent] += weight;
          matched.push(signal);
        }
      }
    }
  }

  const confidence = confidenceFromScores(scores);
  const ranked = (['sales', 'support', 'booking'] as const)
    .map((intent) => [intent, scores[intent]] as const)
    .sort((a, b) => b[1] - a[1]);
  const [topIntent, topScore] = ranked[0];
  const secondScore = ranked[1][1];
  // No evidence, or two classes with the same evidence: nobody wins, a person reads it.
  const intent: RouterIntent = topScore > 0 && topScore > secondScore ? topIntent : 'other';
  // A message that is not about the club at all goes to a person whatever it scored: a class it
  // happens to share vocabulary with is not evidence that a rule should answer it.
  const handoff = handoffSignals(raw);
  const toHuman = handoff.length > 0 || intent === 'other' || confidence < HUMAN_THRESHOLD;
  // A greeting is only ever the carve-out main asked for: nothing matched, so confidence is 0.
  const greeting = handoff.length === 0 && toHuman && confidence === 0 && isGreeting(raw);

  return { intent, confidence, path: toHuman ? 'human' : intent, toHuman, greeting, scores, matched, handoff };
}

/**
 * A rule answers only the classes it was written for. A rule that does not say which classes it
 * answers answers none of them: the old default (an empty or missing list meaning every class)
 * let a rule written before the router answer a message it was never written for. A rule that
 * wants every class now has to say so, and the migration that added the column already gives
 * existing rules all four.
 */
export function ruleAcceptsIntent(intents: unknown, intent: RouterIntent): boolean {
  if (!Array.isArray(intents) || intents.length === 0) return false;
  return intents.includes(intent);
}

/**
 * The welcome text a greeting gets before the thread waits for a person. It obeys the rule's own
 * cooldown so a repeated "السلام عليكم" does not get the welcome over and over.
 */
export function pickWelcomeReply(
  rules: Array<{ id: string; enabled: boolean; welcome_text?: string; cooldown_minutes?: number }>,
  lastAutoReplyAt: string | null,
  nowIso: string,
  lastSentByRule?: Record<string, string | null | undefined>
): { ruleId: string; template: string } | null {
  const nowMs = Date.parse(nowIso);
  for (const rule of rules) {
    if (!rule.enabled || !rule.welcome_text || !rule.welcome_text.trim()) continue;
    const cooldownMs = Math.max(1, rule.cooldown_minutes ?? 30) * 60 * 1000;
    // Same gate as the rule evaluator: the rule's own last send on this thread when the caller
    // knows it, the thread timestamp only as the fallback.
    const lastSent = lastSentByRule ? (lastSentByRule[rule.id] ?? null) : lastAutoReplyAt;
    if (lastSent && nowMs - Date.parse(lastSent) < cooldownMs) continue;
    return { ruleId: rule.id, template: rule.welcome_text };
  }
  return null;
}

/** One audit-log detail line. Never carries the message body. */
export function describeDecision(decision: RouterDecision): string {
  const base = `intent=${decision.intent} confidence=${decision.confidence.toFixed(2)} path=${decision.path}`;
  // The matched phrase is a keyword from a fixed list, never the message itself.
  return decision.handoff?.length ? `${base} handoff=${decision.handoff.join(',')}` : base;
}

/**
 * The audit line for a message no rule answered: which rules were skipped and why (cooldown, off
 * hours, no keyword), or that the thread is opted out. A skip used to leave no trace at all, so a
 * confident question that nothing answered looked exactly like a message that never arrived.
 * Never carries the message body.
 */
export function describeSkip(
  decision: RouterDecision,
  skips: Array<{ ruleId: string; reason: string }>,
  reason?: 'opt_out' | 'replies_off'
): string {
  const base = describeDecision(decision);
  if (reason) return `${base} skip=${reason}`;
  if (!skips.length) return `${base} skip=no_rule`;
  const byReason = new Map<string, string[]>();
  for (const skip of skips) {
    const list = byReason.get(skip.reason) ?? [];
    list.push(skip.ruleId);
    byReason.set(skip.reason, list);
  }
  const parts = [...byReason.entries()].map(([why, ids]) => `${why}:${ids.join(',')}`);
  return `${base} skip=${parts.join(' ')}`.slice(0, 400);
}
