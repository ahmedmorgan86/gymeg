// Vendor-neutral measurement for the public site.
//
// Nothing here loads a third-party script, sets a cookie, or sends anything over
// the network. Events go to three places, all of which already have to exist:
//   1. window.dataLayer (created as a plain queue if absent, so a tag manager
//      installed later can read the same event names),
//   2. a `gymeg:measure` CustomEvent on window,
//   3. window.fbq / window.gtag, ONLY if some other code already put them there.
// Until a Meta Pixel or GA id is supplied and installed, an event therefore
// never leaves the visitor's browser.
//
// Attribution is first-touch and deliberately thin: the five utm_* parameters,
// the referrer's host (never the full referrer URL), and the landing path
// (never the query string). No names, emails, phone numbers, or free text.

export const ATTRIBUTION_STORAGE_KEY = 'gymeg:attribution:v1';
export const MEASURE_EVENT_NAME = 'gymeg:measure';
// First-touch attribution older than this is treated as a new visit, so a
// campaign from last year cannot claim this year's trial.
export const ATTRIBUTION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
type UtmKey = (typeof UTM_KEYS)[number];

export type Attribution = Partial<Record<UtmKey, string>> & {
  referrer_host?: string;
  landing_path?: string;
  captured_at?: string;
};

export type MeasureEventName =
  | 'page_view'
  | 'pricing_view'
  | 'pricing_click'
  | 'trial_cta_click'
  | 'whatsapp_click'
  | 'tour_open'
  | 'billing_cycle_click';

export type MeasurePayload = {
  event: MeasureEventName;
  page_path: string;
  page_lang?: string;
  plan?: string;
  billing_cycle?: string;
} & Attribution;

// A campaign tag is a label, not a place for personal data. Anything that
// looks like an email address is dropped rather than stored or forwarded.
function clean(value: string | null | undefined, lower = false): string | undefined {
  if (!value) return undefined;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!text || text.includes('@')) return undefined;
  return lower ? text.toLowerCase() : text;
}

function referrerHost(referrer: string, ownHost: string): string | undefined {
  if (!referrer) return undefined;
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    return host && host !== ownHost.toLowerCase() ? host : undefined;
  } catch {
    return undefined;
  }
}

export function captureAttribution(input: {
  search: string;
  referrer: string;
  ownHost: string;
  landingPath: string;
  now: Date;
}): Attribution {
  const params = new URLSearchParams(input.search);
  const attribution: Attribution = {};
  for (const key of UTM_KEYS) {
    const value = clean(params.get(key), key === 'utm_source' || key === 'utm_medium');
    if (value) attribution[key] = value;
  }
  const host = referrerHost(input.referrer, input.ownHost);
  if (host) attribution.referrer_host = host;
  const landing = clean(input.landingPath.split('?')[0].split('#')[0]);
  if (landing?.startsWith('/')) attribution.landing_path = landing;
  attribution.captured_at = input.now.toISOString();
  return attribution;
}

function hasSignal(attribution: Attribution | null): boolean {
  if (!attribution) return false;
  return UTM_KEYS.some((key) => attribution[key]) || Boolean(attribution.referrer_host);
}

function isFresh(attribution: Attribution, now: Date): boolean {
  const captured = attribution.captured_at ? Date.parse(attribution.captured_at) : NaN;
  return Number.isFinite(captured) && now.getTime() - captured <= ATTRIBUTION_MAX_AGE_MS;
}

// First attributed touch wins. A visit with no campaign and no external
// referrer does not lock attribution in, so a later ad click is still the
// first touch that says where the visitor came from.
export function mergeFirstTouch(
  existing: Attribution | null,
  incoming: Attribution,
  now: Date,
): Attribution {
  if (existing && hasSignal(existing) && isFresh(existing, now)) return existing;
  if (hasSignal(incoming)) return incoming;
  if (existing && isFresh(existing, now)) return existing;
  return incoming;
}

export function parseStoredAttribution(raw: string | null): Attribution | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const attribution: Attribution = {};
    for (const key of UTM_KEYS) {
      const value = clean(typeof parsed[key] === 'string' ? parsed[key] : null,
        key === 'utm_source' || key === 'utm_medium');
      if (value) attribution[key] = value;
    }
    const host = clean(typeof parsed.referrer_host === 'string' ? parsed.referrer_host : null, true);
    if (host && /^[a-z0-9.-]+$/.test(host)) attribution.referrer_host = host;
    const landing = clean(typeof parsed.landing_path === 'string' ? parsed.landing_path : null);
    if (landing?.startsWith('/')) attribution.landing_path = landing;
    if (typeof parsed.captured_at === 'string' && Number.isFinite(Date.parse(parsed.captured_at))) {
      attribution.captured_at = parsed.captured_at;
    }
    return attribution;
  } catch {
    return null;
  }
}

const WHATSAPP_HOSTS = new Set(['wa.me', 'api.whatsapp.com', 'web.whatsapp.com', 'whatsapp.com']);

// Which public links count as a conversion step. Everything else (sign-in,
// member entry, terms, downloads) is navigation, not measurement.
export function classifyHref(href: string, base: string): MeasureEventName | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (WHATSAPP_HOSTS.has(url.hostname.toLowerCase())) return 'whatsapp_click';
  if (url.pathname === '/sign-in' && url.searchParams.get('register') === '1') {
    return 'trial_cta_click';
  }
  if (url.pathname === '/pricing' || url.pathname === '/en/pricing') return 'pricing_click';
  return null;
}

// Buttons that are not links (the tour, the billing switch) opt in with
// data-measure="<name>"; only these names are honoured.
const MEASURE_ATTRIBUTES: Record<string, MeasureEventName> = {
  tour_open: 'tour_open',
  billing_cycle: 'billing_cycle_click',
};

export function eventForMeasureAttribute(value: string | null): MeasureEventName | null {
  return value ? MEASURE_ATTRIBUTES[value] ?? null : null;
}

export function pageViewEvent(pathname: string): MeasureEventName {
  return pathname === '/pricing' || pathname === '/en/pricing' ? 'pricing_view' : 'page_view';
}

export function buildPayload(input: {
  event: MeasureEventName;
  pagePath: string;
  pageLang?: string;
  plan?: string;
  billingCycle?: string;
  attribution: Attribution;
}): MeasurePayload {
  const payload: MeasurePayload = {event: input.event, page_path: input.pagePath};
  const lang = clean(input.pageLang, true);
  if (lang) payload.page_lang = lang;
  const plan = clean(input.plan, true);
  if (plan) payload.plan = plan;
  const cycle = clean(input.billingCycle, true);
  if (cycle === 'monthly' || cycle === 'yearly') payload.billing_cycle = cycle;
  for (const key of UTM_KEYS) {
    if (input.attribution[key]) payload[key] = input.attribution[key];
  }
  if (input.attribution.referrer_host) payload.referrer_host = input.attribution.referrer_host;
  if (input.attribution.landing_path) payload.landing_path = input.attribution.landing_path;
  return payload;
}

// Meta's standard events, used only when a pixel is already on the page.
// A trial CTA click is intent, not a finished registration, so it is a Lead
// with the plan as content_name; page_view is left to the pixel's own base
// code so it is never counted twice.
const META_EVENTS: Partial<Record<MeasureEventName, string>> = {
  trial_cta_click: 'Lead',
  whatsapp_click: 'Contact',
  pricing_view: 'ViewContent',
  pricing_click: 'ViewContent',
};

export type MeasureWindow = {
  dataLayer?: unknown[];
  fbq?: (...args: unknown[]) => void;
  gtag?: (...args: unknown[]) => void;
  dispatchEvent?: (event: Event) => boolean;
  CustomEvent?: typeof CustomEvent;
};

// Measurement must never break the click it is measuring: every sink is
// isolated, and a throwing vendor global cannot stop the others or the page.
export function dispatchMeasure(win: MeasureWindow, payload: MeasurePayload): void {
  try {
    if (!Array.isArray(win.dataLayer)) win.dataLayer = [];
    win.dataLayer.push({...payload});
  } catch { /* a frozen dataLayer is not the visitor's problem */ }
  try {
    const Ctor = win.CustomEvent ?? (typeof CustomEvent !== 'undefined' ? CustomEvent : undefined);
    if (Ctor && win.dispatchEvent) {
      win.dispatchEvent(new Ctor(MEASURE_EVENT_NAME, {detail: {...payload}}));
    }
  } catch { /* listeners are optional */ }
  const {event, ...params} = payload;
  try {
    // gtag's own config already sends page_view; sending ours too would double it.
    if (typeof win.gtag === 'function' && event !== 'page_view') {
      win.gtag('event', event, params);
    }
  } catch { /* vendor code is not ours to debug in the click path */ }
  try {
    if (typeof win.fbq === 'function') {
      const metaEvent = META_EVENTS[event];
      const metaParams = {...params, content_name: payload.plan ?? event};
      if (metaEvent) win.fbq('track', metaEvent, metaParams);
      else if (event !== 'page_view') win.fbq('trackCustom', event, metaParams);
    }
  } catch { /* as above */ }
}
