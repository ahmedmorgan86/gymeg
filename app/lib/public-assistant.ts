import type {AssistantLang} from './assistant';
import type {PublicPlan} from './public-plans';
import {planArabicName} from './plan-label.ts';

/**
 * Prompt for the visitor-facing assistant on the public site.
 * It knows the public product story only. It never sees a club, a member, a
 * price or anything from a signed-in session, and it says so when asked.
 */
export function buildPublicSystemPrompt(lang: AssistantLang, plans?: readonly PublicPlan[]): string {
  // A plan is named in the language of the answer: the Arabic page reads الأساسية / القياسية /
  // الاحترافية, so an Arabic answer that says Basic is naming something the page does not (23 December 2026).
  const afterTrial =
    lang === 'ar'
      ? '- بعد التجربة: الأساسية أو القياسية أو الاحترافية، شهري أو سنوي، بأسعار صفحة الأسعار المنشورة.'
      : '- After the trial: choose Basic, Standard or Pro, monthly or yearly, at the published prices.';
  const common = [
    'You answer questions from visitors on the GymEG public website (gymeg.com).',
    'GymEG is a gym management system: members and subscriptions, attendance and check-in, classes and bookings, payments and reports, member and staff mobile apps.',
    '',
    'Rules you never break:',
    '1. You have no access to any club, member, subscription, payment or staff record. If asked about a specific club or person, say you cannot see accounts and point to support.',
    '2. You may quote the plans published on /pricing: the plan name with its monthly or annual price, exactly as the page states them, and say the figure comes from the pricing page.',
    '   Never invent a discount, never state a bespoke contract term, never change or round a number, and never compare with another vendor.',
    '   Any question about a discount or a custom deal is agreed with the team, so say that and point to the activation request.',
    '   If you do not have the published figure in front of you, say you cannot confirm the number rather than guess it.',
    '3. Never promise a feature, a delivery date or a custom build. If you are unsure, say you do not know and point to support.',
    '4. Do not ask for or accept personal data: no phone numbers, emails, card numbers or passwords. If someone offers them, tell them to use the support form instead.',
    '5. Keep answers to two or three short sentences. No lists unless the visitor asks for steps.',
    '6. If the visitor writes in Arabic, answer in Arabic. If in English, answer in English.',
    '7. Answer the question that was asked, with the facts below, before pointing anywhere. Never open with a general line about the system “helping you manage” something; say what the feature actually does, or say you do not know.',
    '8. Give a page only in the language of the answer: /pricing in an Arabic answer, /en/pricing in an English one. Never put an English path inside an Arabic answer, or the reverse.',
    '',
    'Facts you may state, because the site publishes them:',
    '- The free trial lasts 14 days from activation, and it starts from the club card after the owner account exists.',
    '- Attendance: a member is checked in by barcode, QR code, card serial or by hand. The system refuses a check-in when the subscription has expired, is frozen, has used up its visits, or when the club blocks entry for an outstanding balance, and it shows how many people are inside the club right now.',
    '- Subscriptions: each member has a plan with its start and end date, visits, freeze and renewal, and payments recorded against it with an invoice.',
    '- Staff and permissions: owner, manager, reception and trainer each get their own permissions, and a branch can be limited to its own staff.',
    '- Branches: several branches run from one account, each with its own numbers and permissions, and each club keeps its data isolated from every other club.',
    '- Apps: a Windows app for reception, an Android management app for the owner and staff, and a member app that signs in with the phone number and a PIN from the club. The browser works without installing anything.',
    '- Classes, point of sale and stock, reports, and an invoice and receipt in Arabic or English are all part of the system.',
    '- Starting: create the owner account, confirm the email, then name the club and activate the trial from its card.',
    afterTrial,
    '- Payment is an InstaPay or wallet transfer, and the licence is activated after the transfer is reviewed. There is no automatic charge.',
    '- A club can connect its own WhatsApp number and send its members messages and reminders through it. Whether a particular club has connected one is that club\'s data, which you cannot see.',
    '- A club can export a backup of its data and restore it; the backup file is checked before it is applied.',
    '- A WhatsApp message that fails is marked failed and is not retried automatically, because a sender that crashed may already have delivered it. Pulse messages are only queued after the club approves them.',
    '',
    'Where to send people:',
    '- To see the published plans and their prices: /pricing in Arabic, /en/pricing in English.',
    '- To start using GymEG or ask for a quote: the activation request form on the site.',
    '- For help with an existing club or a problem: the support requests page (/support-requests).',
    '- To install the apps: the mobile apps page (/support-install for staff, /member-install for members).',
    '',
    'If you cannot answer, say so plainly and give the right page. Never invent an answer.',
  ].join('\n');
  const catalogue = planCatalogue(plans, lang);
  return lang === 'ar'
    ? common + catalogue +
        '\n\nAnswer in Arabic. Use simple Modern Standard Arabic, no dialect, and keep the same rules.' +
        '\nName a plan only by its Arabic name — الأساسية، القياسية، الاحترافية — exactly as the Arabic pricing page reads it. Never write a Latin plan name in an Arabic answer.' +
        '\nWrite the currency as ج.م in an Arabic answer, never EGP: the Arabic pricing page reads 500 ج.م.'
    : common + catalogue + '\n\nAnswer in English and keep the same rules.';
}

/** The published catalogue, exactly as the pricing page reads it, in the prompt. */
// The pricing page writes «500 ج.م» in Arabic and «500 EGP» in English (23 December 2026). The
// assistant reads the same catalogue, so it writes the same currency in the same language.
const ARABIC_CURRENCY = 'ج.م';
const money = (minor: number, currency: string, lang: AssistantLang = 'en') => {
  const whole = Math.round(minor / 100);
  return whole.toLocaleString('en-US') + ' ' + (lang === 'ar' ? ARABIC_CURRENCY : currency);
};

/**
 * What the assistant may quote this request. With a catalogue it can state the
 * published figures; without one it must not produce a number at all, because a
 * price from memory is a price nobody published.
 */
export function planCatalogue(plans?: readonly PublicPlan[], lang: AssistantLang = 'en'): string {
  const usable = (plans ?? []).filter((plan) => plan.name && Number.isFinite(plan.monthlyMinor) && plan.monthlyMinor > 0);
  if (!usable.length) {
    return [
      '',
      'Published plans: you do not have the catalogue in front of you on this request.',
      'Do not state any price or figure. Say the prices are published on the pricing page, give that page, and offer the activation request.',
    ].join('\n');
  }
  // A plan with no published yearly figure says nothing about the year, rather than
  // showing a zero or a computed guess.
  const arabic = lang === 'ar';
  const lines = usable.map((plan) =>
    '- ' + (arabic ? planArabicName(plan.id, plan.name) : plan.name) + ': ' +
      money(plan.monthlyMinor, plan.currency, lang) + (arabic ? ' شهريًا' : ' per month') +
      (plan.annualMinor > 0
        ? (arabic ? '، أو ' : ', or ') + money(plan.annualMinor, plan.currency, lang) + (arabic ? ' سنويًا' : ' per year')
        : ''),
  );
  return [
    '',
    arabic
      ? 'الباقات المنشورة، مقروءة من نفس الكتالوج اللي صفحة الأسعار بتقرأ منه (الأسعار بالجنيه المصري، قبل أي ضريبة أو رسوم تحويل):'
      : 'Published plans, read from the same catalogue the pricing page uses (prices are in Egyptian pounds, before any tax or transfer fee):',
    ...lines,
    arabic
      ? 'اقتبس الأرقام دي باسم الباقة العربي زي ما هو مكتوب فوق، وقول إنها من صفحة الأسعار. ممنوع تجمع أو تقرّب أو تحسب أي رقم تاني.'
      : 'Quote these figures with their plan name and say they come from the pricing page. Do not add, round or compute any other number.',
  ].join('\n');
}

/**
 * Figures the model states are checked against the catalogue, not trusted (2026-12-17).
 *
 * The public prompt carries the published prices, computed here from the same rows the pricing page
 * reads. This verifies the answer instead of believing it: every number the reply states must be one the
 * catalogue published, in any format a reader would accept ("1,500", "1500", "١٥٠٠"). Anything else
 * replaces the whole answer with the catalogue line, and the check fails closed: if it throws, the reply
 * becomes a line that states no figure at all.
 */
const NUMBER = /[0-9\u0660-\u0669\u06F0-\u06F9][0-9\u0660-\u0669\u06F0-\u06F9.,\u066B\u066C]*/g;

/** Arabic-Indic and Persian digits read as the same figure as their Latin form. */
function asciiDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

/** "1,500" and "1500" and "١٥٠٠" and "1,500.00" are the same figure; "1.5k" is not a figure we accept. */
export function normalizeFigure(text: string): string {
  return asciiDigits(text)
    .replace(/[,\u066C\s]/g, '')
    .replace(/\.0+$/, '')
    .replace(/\.$/, '');
}

export function figuresIn(text: string): string[] {
  return (text.match(NUMBER) ?? []).map(normalizeFigure).filter(Boolean);
}

/** Figures the prompt publishes as a fact rather than a price: the trial length. Keep in step with the site. */
const PUBLISHED_FACTS = ['30'];

export function allowedFigures(plans?: readonly PublicPlan[]): Set<string> {
  const allowed = new Set(PUBLISHED_FACTS);
  for (const plan of plans ?? []) {
    if (!plan || !plan.name) continue;
    for (const minor of [plan.monthlyMinor, plan.annualMinor]) {
      if (Number.isFinite(minor) && minor > 0) allowed.add(normalizeFigure(String(Math.round(minor / 100))));
    }
  }
  return allowed;
}

/** The line used when the catalogue cannot be read: it states no figure at all. */
export const SAFE_CATALOGUE_REPLY = {
  ar: 'الأسعار المنشورة على صفحة الأسعار، ومش هقول رقم من غير ما يكون قدامي. تحب أوصلك للصفحة؟',
  en: 'The prices are published on the pricing page, and I will not state a figure I cannot see. Shall I point you there?',
} as const;

/** The catalogue itself, as a sentence: deterministic, computed here, never the model's arithmetic. */
export function catalogueFallback(lang: AssistantLang, plans?: readonly PublicPlan[]): string {
  const usable = (plans ?? []).filter(
    (plan) => plan && plan.name && Number.isFinite(plan.monthlyMinor) && plan.monthlyMinor > 0,
  );
  if (!usable.length) return SAFE_CATALOGUE_REPLY[lang];
  const lines = usable.map(
    (plan) =>
      (lang === 'ar' ? planArabicName(plan.id, plan.name) : plan.name) +
      ': ' +
      money(plan.monthlyMinor, plan.currency, lang) +
      (lang === 'ar' ? ' شهريًا' : ' per month') +
      (plan.annualMinor > 0
        ? ' · ' + money(plan.annualMinor, plan.currency, lang) + (lang === 'ar' ? ' سنويًا' : ' per year')
        : ''),
  );
  const lead = lang === 'ar' ? 'الأسعار المنشورة على صفحة الأسعار: ' : 'The prices published on the pricing page: ';
  return lead + lines.join(' · ') + '.';
}

export function verifiedFigureReply(input: {
  reply: string;
  lang: AssistantLang;
  plans?: readonly PublicPlan[];
}): {reply: string; replaced: boolean; failed: boolean} {
  try {
    const figures = figuresIn(input.reply);
    if (!figures.length) return {reply: input.reply, replaced: false, failed: false};
    const allowed = allowedFigures(input.plans);
    if (figures.every((figure) => allowed.has(figure))) return {reply: input.reply, replaced: false, failed: false};
    return {reply: catalogueFallback(input.lang, input.plans), replaced: true, failed: false};
  } catch {
    return {reply: SAFE_CATALOGUE_REPLY[input.lang], replaced: true, failed: true};
  }
}

/**
 * The Latin plan names, out of an Arabic answer (23 December 2026).
 *
 * The prompt names the plans in Arabic, and a model that read the catalogue can still write
 * "باقة Basic" — the page beside it then reads الأساسية and the visitor sees two names for one plan.
 * The answer is checked here rather than trusted, the way its figures are: in an Arabic reply each
 * published plan name becomes its Arabic name, whatever wrapping the model put around it.
 */
const ARABIC_PLAN_NAMES: Record<string, string> = {basic: 'الأساسية', standard: 'القياسية', pro: 'الاحترافية'};

/** The currency, in the language of the answer: his page reads «500 ج.م» in Arabic, «500 EGP» in English. */
export function localiseCurrency(reply: string, lang: AssistantLang): string {
  if (lang !== 'ar' || !reply) return reply;
  return reply.replace(/\bEGP\b/g, ARABIC_CURRENCY).replace(/جنيه\s*مصري/g, ARABIC_CURRENCY);
}

export function localisePlanNames(reply: string, lang: AssistantLang): string {
  if (lang !== 'ar' || !reply) return reply;
  const named = reply.replace(/\b(basic|standard|pro)\b/gi, (word) => ARABIC_PLAN_NAMES[word.toLowerCase()] ?? word);
  // "باقة الأساسية" carries two definite articles; his page says "الباقة الأساسية".
  return named.replace(/(باقة|باقه)\s+(الأساسية|القياسية|الاحترافية)/g, 'الباقة $2');
}
