import {test, expect} from '@playwright/test';

// Three colours shipped on 21 December keyed on html[data-theme="dark"], which is null on every
// page: /clubs and /pricing put their theme in a different place from / and /sign-in. The rules
// never matched and the dark theme kept its light ink - measured on the live site as 3.15 on the
// pricing badge and 3.30 on the calculator figure. They are tokens now, defined where each surface
// already defines its theme, so there is no selector left to get wrong.
//
// This test reads the computed colour in the page's real dark mode. It does not inject anything:
// an injected rule proves the value, not that the shipped rule reaches the element.
const CASES = [
  {path: '/', selector: '[class*="calculator"] label b', name: 'the calculator figure'},
  {path: '/pricing', selector: '[class*="discountNote"]', name: 'the discount badge'},
  {path: '/sign-in', selector: '[class*="memberStrip"] a', name: 'the member portal link'},
];

for (const c of CASES) {
  test(`${c.name} is readable in the dark theme on ${c.path}`, async ({page}): Promise<void> => {
    await page.goto(c.path, {waitUntil: 'domcontentloaded'});
    await page.evaluate(() => { try { localStorage.setItem('gymos.public-theme', 'dark'); } catch {} });
    await page.reload({waitUntil: 'domcontentloaded'});
    await page.waitForTimeout(600);

    const read = await page.evaluate((selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const cs = getComputedStyle(el);
      const parse = (v: string) => (v.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      // Composite the backgrounds the element actually sits on. Taking the first non-transparent
      // colour treated an 8% tint as an opaque fill: the discount badge sits on
      // rgba(52,211,153,0.08) over the page, and reading that tint as solid green reported 1.26
      // for a badge that measures 10.92 against the surface it is really painted on.
      const rgba = (v: string) => {
        const p = (v.match(/[\d.]+/g) ?? []).map(Number);
        return {rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1};
      };
      const stack: {rgb: number[]; a: number}[] = [];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const layer = rgba(getComputedStyle(n).backgroundColor);
        if (layer.rgb.length === 3 && layer.a > 0) stack.push(layer);
      }
      let under = [255, 255, 255];
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        const {rgb, a} = stack[i];
        under = [0, 1, 2].map((k) => rgb[k] * a + under[k] * (1 - a));
      }
      const bg = `rgb(${under.map((v) => Math.round(v)).join(', ')})`;
      const lum = (rgb: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
      const a = lum(parse(cs.color)), b2 = lum(parse(bg));
      return {color: cs.color, bg, ratio: Math.round(((Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05)) * 100) / 100};
    }, c.selector);

    expect(read, `${c.path} renders no ${c.selector}`).not.toBeNull();
    expect(read!.ratio, `${c.path} ${c.name} is ${read!.color} on ${read!.bg}`).toBeGreaterThanOrEqual(4.5);
  });
}
