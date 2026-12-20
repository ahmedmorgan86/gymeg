// Public measurement exists so ad spend can be judged by trial starts and
// WhatsApp conversations, not clicks. It is vendor-neutral on purpose: no
// pixel id, no third-party script, no cookie, and nothing leaves the browser
// until a vendor global is installed by a later change. These guards hold
// that line, plus the first-touch attribution rules the reports will rely on.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  buildPayload,
  captureAttribution,
  classifyHref,
  dispatchMeasure,
  eventForMeasureAttribute,
  mergeFirstTouch,
  pageViewEvent,
  parseStoredAttribution,
} from '../app/lib/public-measurement.ts';

const now = new Date('2026-12-20T00:00:00.000Z');
const capture = (over = {}) => captureAttribution({
  search: '',
  referrer: '',
  ownHost: 'gymeg.com',
  landingPath: '/',
  now,
  ...over,
});

test('campaign parameters and the referrer host are captured, nothing more', () => {
  const attribution = capture({
    search: '?utm_source=Facebook&utm_medium=CPC&utm_campaign=dec-trial&utm_content=video-a&utm_term=gym+software&email=owner@example.com',
    referrer: 'https://l.facebook.com/l.php?u=https%3A%2F%2Fgymeg.com%2F',
    landingPath: '/pricing?register=1#plans',
  });
  assert.deepEqual(attribution, {
    utm_source: 'facebook',
    utm_medium: 'cpc',
    utm_campaign: 'dec-trial',
    utm_content: 'video-a',
    utm_term: 'gym software',
    referrer_host: 'l.facebook.com',
    landing_path: '/pricing',
    captured_at: now.toISOString(),
  });
});

test('a value that looks like personal data is dropped, not stored', () => {
  const attribution = capture({search: '?utm_source=owner@example.com&utm_campaign=' + 'x'.repeat(200)});
  assert.equal(attribution.utm_source, undefined);
  assert.equal(attribution.utm_campaign.length, 100);
  // Our own pages referring to each other are not a source.
  assert.equal(capture({referrer: 'https://gymeg.com/pricing'}).referrer_host, undefined);
  assert.equal(capture({referrer: 'not a url'}).referrer_host, undefined);
});

test('the first attributed touch wins, and a bare visit does not lock it in', () => {
  const ad = capture({search: '?utm_source=facebook&utm_campaign=dec-trial'});
  const later = capture({search: '?utm_source=google&utm_campaign=brand'});
  assert.equal(mergeFirstTouch(ad, later, now), ad, 'a later campaign does not overwrite the first');

  const bare = capture();
  assert.equal(mergeFirstTouch(bare, ad, now), ad, 'a direct first visit leaves room for the ad click');

  const stale = {...ad, captured_at: '2026-01-01T00:00:00.000Z'};
  assert.equal(mergeFirstTouch(stale, later, now), later, 'attribution older than 90 days expires');
});

test('stored attribution is re-read defensively', () => {
  assert.equal(parseStoredAttribution(null), null);
  assert.equal(parseStoredAttribution('{broken'), null);
  assert.deepEqual(
    parseStoredAttribution(JSON.stringify({
      utm_source: 'Facebook', utm_campaign: 'owner@example.com',
      referrer_host: 'evil.example/path', landing_path: 'https://elsewhere.example/',
      captured_at: 'yesterday', phone: '01000000000',
    })),
    {utm_source: 'facebook'},
    'only known, well-formed campaign labels survive a round trip',
  );
});

test('trial, WhatsApp and pricing links are the measured clicks', () => {
  const base = 'https://gymeg.com/';
  assert.equal(classifyHref('/sign-in?register=1', base), 'trial_cta_click');
  assert.equal(classifyHref('/sign-in?lang=en&register=1', base), 'trial_cta_click');
  assert.equal(classifyHref('https://wa.me/201000000000', base), 'whatsapp_click');
  assert.equal(classifyHref('/pricing', base), 'pricing_click');
  assert.equal(classifyHref('/en/pricing', base), 'pricing_click');
  for (const href of ['/sign-in', '/member', '/terms', '/features', '#downloads', 'https://machroui.com/s/gymeg']) {
    assert.equal(classifyHref(href, base), null, `${href} is navigation, not a conversion step`);
  }
  assert.equal(eventForMeasureAttribute('tour_open'), 'tour_open');
  assert.equal(eventForMeasureAttribute('billing_cycle'), 'billing_cycle_click');
  assert.equal(eventForMeasureAttribute('anything_else'), null);
  assert.equal(pageViewEvent('/pricing'), 'pricing_view');
  assert.equal(pageViewEvent('/en/pricing'), 'pricing_view');
  assert.equal(pageViewEvent('/'), 'page_view');
});

test('events reach dataLayer and listeners, and vendors only if already present', () => {
  const payload = buildPayload({
    event: 'trial_cta_click',
    pagePath: '/pricing',
    pageLang: 'ar',
    plan: 'standard',
    attribution: capture({search: '?utm_source=facebook&utm_campaign=dec-trial'}),
  });
  assert.deepEqual(payload, {
    event: 'trial_cta_click',
    page_path: '/pricing',
    page_lang: 'ar',
    plan: 'standard',
    utm_source: 'facebook',
    utm_campaign: 'dec-trial',
    landing_path: '/',
  });

  const seen = [];
  const bare = {
    dispatchEvent: (event) => { seen.push([event.type, event.detail.event]); return true; },
    CustomEvent,
  };
  dispatchMeasure(bare, payload);
  assert.deepEqual(bare.dataLayer, [payload], 'the queue exists even with no vendor installed');
  assert.deepEqual(seen, [['gymeg:measure', 'trial_cta_click']]);

  const calls = [];
  const withVendors = {
    dataLayer: [],
    fbq: (...args) => calls.push(['fbq', ...args]),
    gtag: (...args) => calls.push(['gtag', ...args]),
  };
  dispatchMeasure(withVendors, payload);
  dispatchMeasure(withVendors, buildPayload({event: 'page_view', pagePath: '/', attribution: {}}));
  assert.deepEqual(calls, [
    ['gtag', 'event', 'trial_cta_click', {
      page_path: '/pricing', page_lang: 'ar', plan: 'standard',
      utm_source: 'facebook', utm_campaign: 'dec-trial', landing_path: '/',
    }],
    ['fbq', 'track', 'Lead', {
      page_path: '/pricing', page_lang: 'ar', plan: 'standard',
      utm_source: 'facebook', utm_campaign: 'dec-trial', landing_path: '/',
      content_name: 'standard',
    }],
  ], 'page_view is left to the vendor base code so it is never counted twice');

  const hostile = {
    dataLayer: Object.freeze([]),
    fbq: () => { throw new Error('vendor broke'); },
    gtag: () => { throw new Error('vendor broke'); },
    dispatchEvent: () => { throw new Error('listener broke'); },
    CustomEvent,
  };
  assert.doesNotThrow(() => dispatchMeasure(hostile, payload),
    'measurement can never break the click it measures');
});

test('the public surfaces mount measurement and no vendor is smuggled in', () => {
  const surfaces = [
    '../app/public-site.tsx',
    '../app/pricing/pricing-site.tsx',
    '../app/features/features-site.tsx',
    '../app/aeo-page.tsx',
    '../app/demo/page.tsx',
    '../app/guides/guide-view.tsx',
  ];
  for (const surface of surfaces) {
    const source = readFileSync(new URL(surface, import.meta.url), 'utf8');
    assert.match(source, /<PublicMeasurement ?\/>/, `${surface} mounts measurement`);
  }
  const layer = readFileSync(new URL('../app/lib/public-measurement.ts', import.meta.url), 'utf8')
    + readFileSync(new URL('../app/public-measurement.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(layer, /connect\.facebook\.net|googletagmanager|google-analytics|document\.cookie|fetch\(|sendBeacon/,
    'no third-party script, cookie, or network call is added by measurement');
  assert.doesNotMatch(layer, /fbq\('init'|gtag\('config'/,
    'no pixel or measurement id is invented here; installing one is a later, explicit change');
  const home = readFileSync(new URL('../app/public-site.tsx', import.meta.url), 'utf8');
  assert.match(home, /data-measure="tour_open"/, 'the tour button is measured');
  assert.match(home, /data-measure-plan=\{plan\.id\}/, 'home plan cards name their plan');
  const pricing = readFileSync(new URL('../app/pricing/pricing-site.tsx', import.meta.url), 'utf8');
  assert.match(pricing, /data-measure-plan=\{plan\.id\}/, 'pricing plan cards name their plan');
});
