import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cataloguePrices} from '../app/lib/plan-catalogue.ts';

// A price on the public pages that disagrees with the catalogue is silent until someone reads
// both by hand. On 21 December the pages served 800 and 1,400 while the catalogue said 950 and
// 1,900 - a stale cached copy, not code - and nothing failed. This check reads the origin with a
// cache-busting request (a cached fetch is exactly what hid it) and names the plan and both
// numbers when they disagree.
//
// It runs where PRICING_BASE_URL is set - the crawl, which is already pointed at the live site -
// and skips everywhere else so a pull request without network access still passes.
const base = process.env.PRICING_BASE_URL?.trim();
const egp = (minor) => Math.round(minor / 100).toLocaleString('en-US');

async function page(path) {
  const separator = path.includes('?') ? '&' : '?';
  const response = await fetch(`${base}${path}${separator}__price_check=${Date.now()}`, {
    cache: 'no-store',
    headers: {'Cache-Control': 'no-cache', Pragma: 'no-cache'},
  });
  assert.equal(response.status, 200, `${path} answered ${response.status}`);
  return response.text();
}

// The page publishes its plans twice: as JSON-LD for machines and as cards for people. The
// JSON-LD is the one to read - it is structured, so a formatting change in the card cannot make
// this check pass on a wrong number. Script blocks are removed from the visible text first, so a
// card that has drifted is compared on its own digits and not on the structured copy above it.
function jsonLdPrices(html) {
  const found = {};
  for (const block of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    let data;
    try {
      data = JSON.parse(block[1]);
    } catch {
      continue;
    }
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const name = typeof node.name === 'string' ? node.name.trim().toLowerCase() : '';
      const offers = node.offers ?? node.priceSpecification;
      if (name && offers && /^(basic|standard|pro)$/.test(name)) {
        const list = Array.isArray(offers) ? offers : [offers];
        for (const offer of list) {
          const price = Number(String(offer.price ?? offer.priceSpecification?.price ?? '').replace(/,/g, ''));
          if (!Number.isFinite(price)) continue;
          const unit = String(offer.priceSpecification?.unitText ?? offer.unitText ?? '').toLowerCase();
          const entry = (found[name] ??= {});
          if (/year|annual|سنة|سنو/.test(unit)) entry.yearly = Math.round(price);
          else if (!entry.monthly) entry.monthly = Math.round(price);
        }
      }
      for (const value of Object.values(node)) walk(value);
    };
    walk(data);
  }
  return found;
}

function visiblePrices(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#x27;|&amp;/g, ' ')
    .replace(/\s+/g, ' ');
  const found = {};
  for (const plan of ['Basic', 'Standard', 'Pro']) {
    const at = text.indexOf(plan);
    if (at < 0) continue;
    const numbers = [...text.slice(at, at + 300).matchAll(/([\d][\d,]{1,7})\s*(?:EGP|ج\.م)/g)].map((m) => Number(m[1].replace(/,/g, '')));
    if (numbers.length >= 2) found[plan.toLowerCase()] = {monthly: numbers[0], yearly: numbers[1]};
  }
  return found;
}

test('the public pricing pages carry the catalogue prices, read from the origin', {skip: !base && 'PRICING_BASE_URL is not set'}, async () => {
  for (const path of ['/pricing', '/en/pricing']) {
    const html = await page(path);
    // The structured copy is authoritative where it carries a number; the card supplies the one
    // it leaves out (the yearly price is published on the card, not always in the JSON-LD).
    const structured = jsonLdPrices(html);
    const shown = visiblePrices(html);
    const prices = {};
    for (const id of ['basic', 'standard', 'pro']) {
      prices[id] = {
        monthly: structured[id]?.monthly ?? shown[id]?.monthly,
        yearly: structured[id]?.yearly ?? shown[id]?.yearly,
      };
    }
    for (const id of ['basic', 'standard', 'pro']) {
      const seen = prices[id];
      assert.ok(seen, `${path}: the ${id} card's prices could not be read`);
      const monthly = Math.round(cataloguePrices[id].monthlyMinor / 100);
      const yearly = Math.round(cataloguePrices[id].annualMinor / 100);
      assert.equal(
        seen.monthly,
        monthly,
        `${path}: ${id} shows ${seen.monthly} EGP a month, the catalogue says ${egp(monthly * 100)}`,
      );
      assert.equal(
        seen.yearly,
        yearly,
        `${path}: ${id} shows ${seen.yearly} EGP a year, the catalogue says ${egp(yearly * 100)}`,
      );
    }
  }
});
