import {test, expect, type Page, type Locator} from '@playwright/test';

// Contrast, measured on the page that is actually painted.
//
// Every other contrast check in this repository reads CSS text: it finds a declaration and
// believes it. That is how the Arabic sign-in screen shipped with a Google button painted
// #F4F3FF on #FCFCFE - the token was used, the declaration was there, and a rule with more
// weight on the same element won the cascade anyway. A declaration is not a colour; the
// colour is what the browser computes.
//
// So this spec reads computed style from a real page and measures the ratio the eye gets,
// for the controls a visitor has to read: the primary submit, the Google/register button,
// both entry tabs, and the footer links. Three widths, two languages, because the failure
// that started this was confined to one of each: wide Arabic, where the card becomes two
// columns and the light column kept the dark palette's text colour.

const WIDTHS = [390, 768, 1280];
const LOCALES = [
  {name: 'ar', path: '/sign-in'},
  {name: 'en', path: '/en/sign-in'},
];

type Rgb = {r: number; g: number; b: number; a: number};

function parseColour(value: string): Rgb | null {
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.some(Number.isNaN)) return null;
  return {r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1};
}

// WCAG 2.1 relative luminance.
function luminance({r, g, b}: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(fg: Rgb, bg: Rgb): number {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (light + 0.05) / (dark + 0.05);
}

function over(fg: Rgb, bg: Rgb): Rgb {
  if (fg.a >= 1) return fg;
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  };
}

// The colour a person sees behind this element: its own background, then the nearest ancestor
// that paints one, with any translucency composited on the way up. A transparent parent is not
// a colour, and stopping at the first element with a `background-color` of rgba(0,0,0,0) is how
// a light-on-light pair gets reported as light-on-white.
async function paintedBackground(locator: Locator): Promise<Rgb> {
  return locator.evaluate((node) => {
    const chain: string[] = [];
    let el: Element | null = node;
    while (el) {
      const c = getComputedStyle(el).backgroundColor;
      chain.push(c);
      if (c && !/rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/.test(c) && c !== 'transparent') {
        const m = c.match(/rgba?\(([^)]+)\)/);
        const parts = m ? m[1].split(/[\s,/]+/).filter(Boolean).map(Number) : [];
        if (parts.length < 4 || parts[3] >= 1) break;
      }
      el = el.parentElement;
    }
    return chain.join('|');
  }).then((chain: string) => {
    const layers = chain
      .split('|')
      .map(parseColour)
      .filter((c): c is Rgb => !!c && !(c.a === 0));
    // Paint back to front: start from the page's own canvas.
    let base: Rgb = {r: 255, g: 255, b: 255, a: 1};
    for (const layer of layers.reverse()) base = over(layer, base);
    return base;
  });
}

async function ratioOf(locator: Locator) {
  const [colour, fontSize, fontWeight] = await Promise.all([
    locator.evaluate((n) => getComputedStyle(n).color),
    locator.evaluate((n) => parseFloat(getComputedStyle(n).fontSize)),
    locator.evaluate((n) => getComputedStyle(n).fontWeight),
  ]);
  const fg = parseColour(colour);
  if (!fg) throw new Error(`unreadable colour: ${colour}`);
  const bg = await paintedBackground(locator);
  const weight = Number(fontWeight) || 400;
  // WCAG "large text": 18.66px bold, or 24px at any weight.
  const large = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
  return {
    ratio: contrast(over(fg, bg), bg),
    required: large ? 3 : 4.5,
    fg: colour,
    bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
    fontSize,
    weight,
  };
}

async function openSignIn(page: Page, path: string, width: number) {
  await page.setViewportSize({width, height: width === 390 ? 844 : 800});
  await page.goto(path, {waitUntil: 'domcontentloaded'});
  // The card is the thing under test; waiting on it means a skeleton is never measured.
  await page.locator('form').first().waitFor({state: 'visible', timeout: 30000});
}

for (const locale of LOCALES) {
  for (const width of WIDTHS) {
    test(`every sign-in control is readable: ${locale.name} at ${width}`, async ({page}) => {
      await openSignIn(page, locale.path, width);

      // Selectors name the markup's own affordances, never a CSS-module class: Next.js hashes
      // those, so `.entryTabs button` would match nothing and the test would fail for the wrong
      // reason - which is the failure mode this spec exists to end.
      const tabs = page.locator('nav[aria-label] button[aria-pressed]');
      const targets: {label: string; locator: Locator}[] = [
        {label: 'primary submit', locator: page.locator('form button').last()},
        {label: 'google button', locator: page.getByRole('button', {name: /google|جوجل/i}).first()},
        {label: 'first entry tab', locator: tabs.first()},
        {label: 'last entry tab', locator: tabs.last()},
        {label: 'forgot-password link', locator: page.locator('a[href*="forgot-password"]').first()},
        {label: 'terms link', locator: page.locator('a[href*="terms"]').first()},
      ];

      const failures: string[] = [];
      for (const target of targets) {
        if ((await target.locator.count()) === 0) {
          failures.push(`${target.label}: not on the page`);
          continue;
        }
        const result = await ratioOf(target.locator);
        const line = `${target.label}: ${result.ratio.toFixed(2)}:1 (needs ${result.required}:1) ` +
          `text ${result.fg} on ${result.bg}, ${result.fontSize}px/${result.weight}`;
        if (result.ratio + 0.005 < result.required) failures.push(line);
        else test.info().annotations.push({type: 'contrast', description: line});
      }

      expect(
        failures,
        `${locale.name} ${width}px: ${failures.length} control(s) below the contrast floor. ` +
          `Measured from computed style on the painted page, not from the stylesheet.`,
      ).toEqual([]);
    });
  }
}
