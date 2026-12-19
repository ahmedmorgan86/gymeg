import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {aeoPages} from '../app/lib/aeo-pages.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sitemapSource = read('app/sitemap.ts');

test('the sitemap lists every answer and comparison page in both languages', () => {
  assert.match(sitemapSource, /aeoPages/, 'the sitemap builds its answer entries from the page list');
  for (const page of aeoPages) {
    assert.ok(page.slug.startsWith('/'), `${page.slug} is absolute`);
  }
  const answerPages = aeoPages.filter((page) => !page.slug.startsWith('/compare/'));
  assert.equal(answerPages.length, 8, 'seven answer pages plus the FAQ');
  assert.equal(aeoPages.filter((page) => page.slug.startsWith('/compare/')).length, 2, 'two comparison pages');
  assert.match(sitemapSource, /origin\+'\/en'\+page\.slug/, 'each page is listed in English too');
  assert.match(sitemapSource, /'x-default':ar/, 'each pair names its default language');
});

test('the trial page carries the site header and footer and keeps the language in its links', () => {
  const demo = read('app/demo/page.tsx');
  assert.match(demo, /<PublicChrome/, 'the trial page renders the shared chrome');
  assert.match(demo, /en \? '\/sign-in\?register=1&lang=en' : '\/sign-in\?register=1'/, 'sign-up keeps the language');
  assert.match(demo, /en \? '\/en' : '\/'/, 'back to home follows the language');
  assert.doesNotMatch(demo, /<main className="auth-shell" dir=/, 'the chrome owns the direction, not the card');
});

test('the 404 answers in the language of the address that failed', () => {
  const view = read('app/not-found-view.tsx');
  assert.match(view, /usePathname/, 'the 404 reads the address');
  assert.match(view, /startsWith\('\/en\/'\)/, 'an English address answers in English');
  assert.match(view, /<PublicChrome/, 'the 404 carries the header and footer');
  assert.doesNotMatch(view, /This page could not be found\.\s*<\/p>\s*<\/div>\s*<\/main>/, 'no English line is left inside the Arabic view');
});

test('the shared chrome is bilingual and links the real pages', () => {
  const chrome = read('app/public-chrome.tsx');
  assert.match(chrome, /export function PublicHeader/);
  assert.match(chrome, /export function PublicFooter/);
  assert.match(chrome, /<SiteBadge \/>/, 'the footer keeps the listing badge');
  assert.match(chrome, /'\/en\/pricing' : '\/pricing'/, 'pricing follows the language');
});

test('the answer pages carry the site header and footer', () => {
  const page = read('app/aeo-page.tsx');
  assert.match(page, /<PublicChrome/, 'the answer page renders the shared chrome');
  assert.match(page, /otherHref=\{en \? page\.slug : '\/en' \+ page\.slug\}/, 'the language switch points at the twin page');
  assert.doesNotMatch(page, /<header className=\{styles\.top\}>/, 'the old one-line header is gone');
});

test('the features section bar scrolls visibly instead of hiding its scrollbar', () => {
  const css = read('app/features/features.module.css');
  assert.doesNotMatch(css, /scrollbar-width:none/, 'the bar no longer hides its scrollbar');
  assert.match(css, /scrollbar-width:thin/, 'the bar shows a thin scrollbar');
  assert.match(css, /\.tocInner::-webkit-scrollbar-thumb/, 'the scrollbar has a visible thumb');
});

test('the shared chrome carries the site identity, not a bare wordmark', () => {
  const chrome = read('app/public-chrome.tsx');
  assert.match(chrome, /<small>\{t\(en, 'نظام إدارة الجيم', 'GYM MANAGEMENT'\)\}<\/small>/, 'the brand keeps the site subtitle');
});

test('the public calls to action point where their words say', () => {
  const features = read('app/features/features-site.tsx');
  // Until 2026-12-17 the English side of this link was the English about page's downloads anchor;
  // the English site now has its own /en/downloads page, so the assertion follows the new
  // destination while keeping the rule it was written for: the link stays in the page language.
  assert.match(features, /href=\{en\?'\/en\/downloads':'\/#downloads'\}/, 'downloads stay in the page language, and English has its own page');
  // The free-trial button opened /demo until 2026-12-15, when the owner made the trial button open
  // registration on every page: the home page already went to /sign-in, and /features was the last
  // page whose own copy said "start the 30-day trial" and then opened a walk-through. /demo stays
  // reachable from the navigation and the home page's demo section; it just stopped being what a
  // trial button does. The assertion follows the decision rather than the old destination.
  assert.match(features, /href=\{trialHref\}/, 'the free trial goes to the shared trial destination');
  assert.doesNotMatch(features, /\/demo/, 'a trial link on /features still opens the walk-through');
  const pricing = read('app/pricing/pricing-site.tsx');
  // The owner changed this on 15 Dec: the secondary action on /pricing is the WhatsApp contact,
  // because /clubs is behind sign-in and blocked in robots, so it is not a public action.
  assert.match(pricing, /href=\{`https:\/\/wa\.me\/\$\{WHATSAPP_NUMBER\}`\}[^>]*>\{t\('الشراء والتفعيل'/, 'purchase and activation goes to the club account');
});

test('the legal pages set the document language and direction', () => {
  const legal = read('app/legal-page.tsx');
  assert.doesNotMatch(legal, /HtmlLang/, 'the document language is not patched by a script');
  for (const kind of ['terms', 'privacy']) {
    const page = read('app/en/' + kind + '/page.tsx');
    assert.match(page, /legalMetadata\('\w+', true\)/, `the English ${kind} declares an English document`);
    const arabic = read('app/' + kind + '/page.tsx');
    assert.match(arabic, new RegExp("permanentRedirect\\('/en/" + kind + "'\\)"), `?lang=en on ${kind} goes to the English route`);
  }
});

// The bar was 44px until 2026-12-17, when the spacing rules set buttons at 48px tall with 8px between
// them. The assertion follows the rule; the intent (a thumb can hit it) is unchanged.
test('phone tap targets reach 48px and the footers clear the floating buttons', () => {
  const files = ['app/public-site.module.css', 'app/public-chrome.module.css', 'app/pricing/pricing.module.css'];
  for (const path of files) {
    const css = read(path);
    assert.match(css, /min-height:48px/, `${path} raises the tap targets`);
    assert.match(css, /padding-bottom:104px/, `${path} leaves room for the floating buttons`);
  }
  assert.match(read('app/features/features.module.css'), /\.tocInner a\{[^}]*min-height:48px/, 'the section pills reach 48px like every other target');
});

test('the yearly prices keep their digit order inside an Arabic sentence', () => {
  const site = read('app/public-site.tsx');
  // The figures come from plan-catalogue.ts now, so the source carries the interpolation and
  // the isolation marks around it. The rule is unchanged: every figure is wrapped in FSI/PDI,
  // and no bare run of digits is joined by the Arabic conjunction.
  assert.match(site, /الاشتراك السنوي \u2066\$\{P\.basic\.y\}\u2069 و\u2066\$\{P\.standard\.y\}\u2069 و\u2066\$\{P\.pro\.y\}\u2069 ج\.م/, 'each figure is isolated');
  assert.doesNotMatch(site, /الاشتراك السنوي 5,000 و8,000/, 'no bare run of figures joined by the Arabic conjunction');
});
