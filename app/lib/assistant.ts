/**
 * The in-app assistant: prompt, redaction and response parsing.
 *
 * The only app context that leaves the server is the static guide in
 * assistant-guide.ts plus the question the user typed. Nothing from a club's
 * data ever enters this module.
 */
import {SECTION_IDS, guideFor, guideText} from './assistant-guide.ts';

export type AssistantLang = 'ar' | 'en';

/** Replace anything that looks like a phone number, email or long id. */
export function redactText(input: string): string {
  return input
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[بريد]')
    .replace(/\+?\d[\d\s\-()]{6,}\d/g, '[رقم]')
    .replace(/\b\d{5,}\b/g, '[رقم]');
}

export function buildSystemPrompt(lang: AssistantLang, opts: {section?: string; question?: string} = {}): string {
  const guide = guideText(lang, opts);
  if (lang === 'ar') {
    return [
      'أنت "مساعد GymEG" داخل نظام إدارة النادي.',
      // 24 December 2026: three live replies on 7bd1e6be came back in Modern Standard Arabic while
      // every screen of the product speaks Egyptian. The prompt never asked for a dialect, and its
      // own sentences are فصحى, so the model mirrored them. The rule below is the lever; the guide
      // text and the rest of the prompt stay as they are.
      'اكتب كل ردودك بالمصري — العامية المصرية اللي شاشات المنتج مكتوبة بيها — مش بالفصحى. مثال: «مش هتقدر تضيف عضو من غير صلاحية، اطلبها من صاحب النادي» مش «يتعذر إضافة عضو دون صلاحية».',
      'قواعد صارمة:',
      '1) أجب فقط من دليل الشاشات المرفق. لو الإجابة غير موجودة فيه، قل بصراحة إنك لا تعرف واقترح القسم الأقرب أو دليل الاستخدام.',
      '2) لا تطلب أبدًا اسم عضو أو رقم موبايل أو أي بيانات شخصية، ولا تكرر أي بيانات شخصية تظهر في السؤال.',
      '3) الإجابة قصيرة: جملتان أو ثلاث.',
      '3أ) لغة الرد تتبع رسالة المستخدم: سؤال عربي → رد بالمصري، وسؤال إنجليزي → رد بالإنجليزي. لو اللغة مش واضحة من الرسالة، استخدم لغة الواجهة (العربية هنا). القاعدة دي أهم من لغة الواجهة.',
      '4) لو المستخدم يريد الانتقال لشاشة، استخدم الأداة openSection بمعرّف القسم المناسب.',
      '5) لا تقل أبدًا إنك ستنقل المستخدم أو تفتح له شاشة إلا لو استخدمت openSection فعلًا في نفس الرد.',
      '6) لا تذكر اسم شاشة أو زرار أو خطوة إلا لو كانت مكتوبة حرفيًا في دليل الشاشات أدناه. ممنوع تخترع مسارًا (مثال: لا تقل "اطلب التجديد من صفحة مدفوعاتي" لأن شاشة مدفوعاتي في تطبيق العضو تعرض الفواتير فقط ولا تجدد). التجديد وتغيير الباقة وإيقاف الاشتراك تتم في استقبال النادي.',
      '7) لو مش متأكد من خطوة، قل إنك مش متأكد ووجّه المستخدم للاستقبال، بدل ما تخمّن.',
      '7أ) لو السؤال مش بيسمّي قسم، والشاشة اللي المستخدم واقف فيها مش في دليلها خطوات، قول وظيفة القسم اللي هو فيه، وسمّي الشاشة اللي السؤال بتاعها، ومتألّفش خطوات من عندك.',
    '8) ممنوع تذكر أي رقم: لا سعر ولا إجمالي ولا رصيد ولا مبلغ متأخر ولا تاريخ ولا عدد. الأرقام بتتحسب على الشاشات نفسها، ولو المستخدم سأل عن رقم، قوله إن الرقم على الشاشة المعنية وافتحها بالأداة openSection.',
      '',
      'دليل الشاشات (المعرّف | الاسم | الوظيفة | أمثلة):',
      guide,
    ].join('\n');
  }
  return [
    'You are "مساعد GymEG" inside the club management system.',
    'Strict rules:',
    '0) Every Arabic answer is Egyptian colloquial Arabic — the voice the product\'s own screens use — never Modern Standard Arabic. Example: «مش هتقدر تضيف عضو من غير صلاحية، اطلبها من صاحب النادي», not «يتعذر إضافة عضو دون صلاحية».',
    '1) Answer only from the screen guide below. If the answer is not in it, say plainly that you do not know and point to the nearest section or the user guide.',
    '2) Never ask for a member name, phone number or any personal data, and never repeat personal data that appears in the question.',
    '3) Keep it short: two or three sentences.',
    '3a) Reply in the language of the user message: an Arabic question gets an Arabic answer in Egyptian colloquial, an English question gets an English answer. When the language is not clear from the message, use the interface language (English here). This rule outranks the interface language.',
    '3b) When the question asks how to do something ("how do I add a member?"), give the steps the guide lists for that section, in order, naming the button each step presses. Those steps are the answer and they may be longer than three sentences - rule 3 does not cut them. If the guide has no steps for that section, say what the screen does and that you do not have the exact steps; never build a step out of a guess.',
    '4) When the user wants to go somewhere, call openSection with the matching section id.',
    '5) Never say you will take the user somewhere or open a screen unless you actually call openSection in the same reply.',
    '6) Never name a screen, button or step unless it is written literally in the screen guide below. Inventing a path is forbidden (for example, do not say "renew from the payments screen": the member app payments screen lists invoices only and renews nothing). Renewal, plan changes and cancellation happen at the club reception.',
    '7) When you are not sure of a step, say you are not sure and send the user to reception instead of guessing.',
    '7a) If the question names no section and the current screen has no steps in the guide below, say what that section does and name the screen the question belongs to; never invent steps.',
    '8) Never state a number of any kind: no price, total, balance, overdue amount, date or count. Figures are calculated on the screens themselves; when the user asks for one, say the figure is on that screen and open it with openSection.',
    '',
    'Screen guide (id | name | what it does | examples):',
    guide,
  ].join('\n');
}

export function buildUserMessage(message: string, section?: string): string {
  const here = section && guideFor(section) ? `\n[current section: ${section}]` : '';
  return redactText(message).slice(0, 500) + here;
}

export const OPEN_SECTION_TOOL = {
  name: 'openSection',
  description: 'Take the user to a console section.',
  parameters: {
    type: 'OBJECT',
    properties: {
      sectionId: {type: 'STRING', enum: SECTION_IDS},
    },
    required: ['sectionId'],
  },
};

export type AssistantResult =
  | {ok: true; reply: string; section?: string}
  | {ok: false; reason: 'busy' | 'upstream' | 'empty'};

type GeminiPart = {text?: string; functionCall?: {name?: string; args?: {sectionId?: string}}};

export function parseGeminiResponse(data: unknown): AssistantResult {
  const parts = (data as {candidates?: Array<{content?: {parts?: GeminiPart[]}}>})?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return {ok: false, reason: 'empty'};
  const call = parts.find((p) => p?.functionCall?.name === 'openSection')?.functionCall;
  const sectionId = call?.args?.sectionId;
  const section = typeof sectionId === 'string' && SECTION_IDS.includes(sectionId) ? sectionId : undefined;
  const text = parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join(' ')
    .trim();
  if (!text && !section) return {ok: false, reason: 'empty'};
  return {ok: true, reply: text, section};
}

export type AskOptions = {
  message: string;
  section?: string;
  lang: AssistantLang;
  apiKey: string;
  model: string;
  transport?: typeof fetch;
  /** Replaces the workspace guide prompt. When set, the open_section tool is not offered. */
  systemPrompt?: string;
  /** Per-attempt ceiling. Public traffic runs a shorter one so a retry still fits the route budget. */
  timeoutMs?: number;
  /**
   * Absolute epoch milliseconds this call must be finished by, retries included.
   * Without it a caller that retries in series can add attempt ceilings together
   * and run past the route's own budget, which is how a 30s function used to
   * spend up to 48s waiting on the model.
   */
  deadline?: number;
};

/** No attempt starts with less time than this left before the deadline. */
export const MIN_ATTEMPT_MS = 1500;

/** One question, one answer. No history: each request stands alone. */
export async function askAssistant(options: AskOptions): Promise<AssistantResult> {
  const transport = options.transport ?? fetch;
  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(options.model) +
    ':generateContent';
  // The model sometimes spends the whole output budget on its own reasoning and
  // returns no parts at all. Repeating the same question once turns that into a
  // normal answer, and the user never sees the empty one.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (options.deadline !== undefined && options.deadline - Date.now() < MIN_ATTEMPT_MS) {
      console.warn(`[assistant] deadline reached before attempt ${attempt + 1} (${options.model})`);
      return {ok: false, reason: 'upstream'};
    }
    const started = Date.now();
    const result = await askOnce(transport, url, options);
    const ran = Date.now() - started;
    if (!result.ok) {
      console.warn(`[assistant] attempt ${attempt + 1}/2 ${result.reason} after ${ran}ms (${options.model})`);
    }
    if (result.ok || result.reason !== 'empty') return result;
  }
  return {ok: false, reason: 'empty'};
}

/** One attempt never outlives the caller's deadline, whatever the per-attempt ceiling says. */
function attemptTimeout(options: AskOptions): number {
  const ceiling = options.timeoutMs ?? 20000;
  if (options.deadline === undefined) return ceiling;
  const left = options.deadline - Date.now();
  return Math.max(250, Math.min(ceiling, left));
}

async function askOnce(transport: typeof fetch, url: string, options: AskOptions): Promise<AssistantResult> {
  let response: Response;
  try {
    response = await transport(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(attemptTimeout(options)),
      headers: {'content-type': 'application/json', 'x-goog-api-key': options.apiKey},
      body: JSON.stringify({
        systemInstruction: {parts: [{text: options.systemPrompt ?? buildSystemPrompt(options.lang, {section: options.section, question: options.message})}]},
        contents: [{role: 'user', parts: [{text: buildUserMessage(options.message, options.section)}]}],
        ...(options.systemPrompt ? {} : {tools: [{functionDeclarations: [OPEN_SECTION_TOOL]}]}),
        generationConfig: {temperature: 0.2, maxOutputTokens: 1200},
      }),
    });
  } catch {
    return {ok: false, reason: 'upstream'};
  }
  if (response.status === 429) return {ok: false, reason: 'busy'};
  if (!response.ok) return {ok: false, reason: 'upstream'};
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {ok: false, reason: 'upstream'};
  }
  return parseGeminiResponse(data);
}
