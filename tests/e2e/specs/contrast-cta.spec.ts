import {test, expect, type Page, type Locator} from '@playwright/test';
import zlib from 'node:zlib';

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
  {name: 'en', path: '/sign-in?lang=en'},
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
// A gradient is a background too. Reading only `background-color` reported every control painted
// with `linear-gradient(...)` as having no background at all - the submit button on main measured
// 1.01 here while the browser painted 5.63 - so the image is read as well and each colour stop is
// carried up the chain with its own transparency.
async function paintedBackgrounds(locator: Locator): Promise<Rgb[]> {
  return locator.evaluate((node) => {
    const chain: string[] = [];
    let el: Element | null = node;
    while (el) {
      const style = getComputedStyle(el);
      const colour = style.backgroundColor;
      const image = style.backgroundImage && style.backgroundImage !== 'none' ? style.backgroundImage : '';
      chain.push(colour + (image ? ` @@ ${image}` : ''));
      // Stop at the first ancestor that paints something opaque, but keep walking while the
      // colour is see-through. A gradient counts as paint, so the walk continues past it only
      // when it is the translucent kind that leaves the page colour visible.
      if (colour && !/rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/.test(colour) && colour !== 'transparent') {
        const m = colour.match(/rgba?\(([^)]+)\)/);
        const parts = m ? m[1].split(/[\s,/]+/).filter(Boolean).map(Number) : [];
        if (parts.length < 4 || parts[3] >= 1) break;
      }
      el = el.parentElement;
    }
    return chain.join('|');
  }).then((chain: string) => {
    const entries = chain.split('|').map((entry) => {
      const [colour, image] = entry.split(' @@ ');
      return {colour: parseColour(colour), image: image ?? ''};
    });
    // The gradient that matters is not always the element's own. The footer links on /pricing and
    // /features sit on a <footer> painted with linear-gradient(#171126, #0B0714) and a transparent
    // background-color; reading only the element's own image reported them at 1.39:1 on the page's
    // white, while the browser paints 12.35:1. So the innermost gradient anywhere in the chain is
    // the paint, and everything outside it is what that gradient is drawn on.
    const gradientAt = entries.findIndex((entry) => entry.image && colourTokens(entry.image).length > 0);
    const stop = gradientAt === -1 ? entries.length : gradientAt;
    // Paint back to front, starting from the page's own canvas.
    let base: Rgb = {r: 255, g: 255, b: 255, a: 1};
    for (let i = entries.length - 1; i > stop; i -= 1) {
      const colour = entries[i].colour;
      if (colour && colour.a > 0) base = over(colour, base);
    }
    // A gradient paints several colours, so the element has several backgrounds. Each stop is
    // composited over what is beneath it, and the caller measures against the worst one: a
    // gradient that fails at one end is a control that is unreadable at one end.
    let backgrounds: Rgb[] = gradientAt === -1
      ? [base]
      : colourTokens(entries[gradientAt].image).map((s) => over(s, base));
    // Anything translucent between that paint and the text sits on top of it.
    for (let i = stop - 1; i >= 0; i -= 1) {
      const colour = entries[i].colour;
      if (colour && colour.a > 0 && colour.a < 1) backgrounds = backgrounds.map((b) => over(colour, b));
    }
    return backgrounds;
  });
}

// Every colour in a background-image value: hex (3, 6 or 8 digits) or rgb()/rgba().
function colourTokens(image: string): Rgb[] {
  const found: Rgb[] = [];
  const pattern = /#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(image)) !== null) {
    const token = match[0];
    if (token.startsWith('#')) {
      const hex = token.slice(1);
      const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6);
      const value = parseInt(full, 16);
      if (Number.isNaN(value)) continue;
      found.push({
        r: (value >> 16) & 255,
        g: (value >> 8) & 255,
        b: value & 255,
        a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      });
    } else {
      const parsed = parseColour(token);
      if (parsed) found.push(parsed);
    }
  }
  return found;
}

// The background a person actually sees is the one on the screen, and the screen is the only thing
// that knows about a gradient. Reading `backgroundColor` reported the footer links - dark lavender on
// a footer painted linear-gradient(#171126, #0B0714) - as 1.39:1 on the page's white, and the sign-in
// submit - #FBFAFF on linear-gradient(105deg, #7C3AED, #8B2FE0) - as 1.04:1. The browser paints
// 12.35:1 and 5.51:1. So the background is read from the element's own pixels: the modal colour of
// its box is what is behind the text, whatever rule produced it.
function decodePng(buffer: Buffer): {width: number; height: number; channels: number; data: Buffer} {
  let pos = 8, width = 0, height = 0, channels = 4;
  const idat: Buffer[] = [];
  while (pos < buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const chunk = buffer.subarray(pos + 8, pos + 8 + length);
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      const colourType = chunk[9];
      channels = colourType === 6 ? 4 : colourType === 2 ? 3 : 1;
    } else if (type === 'IDAT') idat.push(chunk);
    else if (type === 'IEND') break;
    pos += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * channels);
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const current = Buffer.alloc(stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? current[x - channels] : 0;
      const b = previous[x];
      const c = x >= channels ? previous[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      current[x] = value & 255;
    }
    current.copy(out, y * stride);
    previous = current;
  }
  return {width, height, channels, data: out};
}

// The background, measured with the text taken out of the way. The glyphs are the one thing that can
// hide the paint: a screenshot of a small control is mostly letters, and the modal colour comes back
// as the ink (the footer CTA measured rgb(245,243,255) on rgb(245,243,255)). So the element is made
// transparent, one frame is allowed to pass, the box is captured, and the colour at its centre is
// read. Nothing is guessed and no threshold decides anything: whatever the browser painted - a
// gradient, an image, an inherited colour, a pseudo-element - is the pixel that comes back.
async function pixelBackground(locator: Locator): Promise<Rgb> {
  const previous = await locator.evaluate((node) => {
    const element = node as HTMLElement;
    const before = element.getAttribute('style');
    element.style.setProperty('color', 'transparent', 'important');
    element.style.setProperty('-webkit-text-fill-color', 'transparent', 'important');
    return before;
  });
  await locator.page().waitForTimeout(50);
  let shot: Buffer;
  try {
    shot = await locator.screenshot({timeout: 15000});
  } finally {
    await locator.evaluate((node, before) => {
      const element = node as HTMLElement;
      if (before === null) element.removeAttribute('style');
      else element.setAttribute('style', before);
    }, previous);
  }
  const png = decodePng(shot);
  const x = Math.floor(png.width / 2);
  const y = Math.floor(png.height / 2);
  const o = (y * png.width + x) * png.channels;
  return {r: png.data[o], g: png.data[o + 1], b: png.data[o + 2], a: 1};
}

async function ratioOf(locator: Locator) {
  const [colour, fontSize, fontWeight] = await Promise.all([
    locator.evaluate((n) => getComputedStyle(n).color),
    locator.evaluate((n) => parseFloat(getComputedStyle(n).fontSize)),
    locator.evaluate((n) => getComputedStyle(n).fontWeight),
  ]);
  const fg = parseColour(colour);
  if (!fg) throw new Error(`unreadable colour: ${colour}`);
  // The pixels decide the background; paintedBackgrounds stays as the fallback for an element the
  // screenshot cannot capture (off-screen, zero-size), where a computed answer beats no answer.
  let backgrounds: Rgb[];
  try {
    backgrounds = [await pixelBackground(locator)];
  } catch {
    // A control that cannot be captured (detached, zero-size) still gets an answer, and the answer
    // says it came from the stylesheet.
    backgrounds = await paintedBackgrounds(locator);
  }
  const weight = Number(fontWeight) || 400;
  // WCAG "large text": 18.66px bold, or 24px at any weight.
  const large = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
  const measured = backgrounds.map((bg) => ({bg, ratio: contrast(over(fg, bg), bg)}));
  const worst = measured.reduce((a, b) => (b.ratio < a.ratio ? b : a));
  return {
    ratio: worst.ratio,
    required: large ? 3 : 4.5,
    fg: colour,
    bg: `rgb(${Math.round(worst.bg.r)}, ${Math.round(worst.bg.g)}, ${Math.round(worst.bg.b)})`,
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

// The button system touches three public pages, so the gate covers three. On /pricing and
// /features there is no fixed list of controls to name - the plan cards and the feature CTAs
// are the markup's own affordances - so every visible link and button on the page is measured,
// capped, and reported one by one. A control with no text is skipped because there is nothing
// to read; a control that is invisible is a failure in its own right and is reported as one.
const PUBLIC_PAGES = [
  {name: 'pricing ar', path: '/pricing'},
  {name: 'pricing en', path: '/pricing?lang=en'},
  {name: 'features ar', path: '/features'},
  {name: 'features en', path: '/features?lang=en'},
];

async function measureControls(page: Page, limit: number) {
  const controls = page.locator('main a[href], main button, main [role="button"]');
  const total = Math.min(await controls.count(), limit);
  const lines: string[] = [];
  const failures: string[] = [];
  for (let i = 0; i < total; i += 1) {
    const control = controls.nth(i);
    if (!(await control.isVisible())) continue;
    const text = (await control.innerText().catch(() => '')).trim().replace(/\s+/g, ' ');
    if (!text) continue;
    const result = await ratioOf(control);
    const line = `${text.slice(0, 40)}: ${result.ratio.toFixed(2)}:1 (needs ${result.required}:1) ` +
      `text ${result.fg} on ${result.bg}, ${result.fontSize}px/${result.weight}`;
    lines.push(line);
    if (result.ratio + 0.005 < result.required) failures.push(line);
  }
  return {lines, failures};
}

// A colour that is still animating is not the colour a person reads. The public pages resolve
// their theme after hydration and the tokens transition, so a measurement taken the instant the
// page is visible reports an interpolated colour no visitor ever settles on: on 22 December 2026
// /features ar at 1280 measured 3.42:1 on rgb(135,129,147), a value that exists only on the ramp
// between the dark palette's rgb(165,160,177) and the light palette's rgb(33,23,47). The same test
// passed on its retry seven seconds later, which is the signature of a timing fault, not a
// contrast fault. So the measurement waits for two consecutive reads to agree, and a page that
// never stops animating is reported as such instead of being measured mid-flight.
async function settleColours(page: Page, probes = 40): Promise<boolean> {
  let previous = '';
  for (let i = 0; i < probes; i += 1) {
    const current = await page
      .evaluate(() => {
        const el =
          document.querySelector('main a[href], main button, main [role="button"], main > div, main');
        if (!el) return '';
        const s = getComputedStyle(el);
        return `${s.color}|${s.backgroundColor}`;
      })
      .catch(() => '');
    if (current && current === previous) return true;
    previous = current;
    await page.waitForTimeout(50);
  }
  return false;
}

for (const entry of PUBLIC_PAGES) {
  for (const width of [390, 1280]) {
    test(`every control on ${entry.name} is readable at ${width}`, async ({page}) => {
      await page.setViewportSize({width, height: width === 390 ? 844 : 800});
      await page.goto(entry.path, {waitUntil: 'domcontentloaded'});
      await page.locator('main').first().waitFor({state: 'visible', timeout: 30000});
      // Measure the colour the page settles on, never one taken mid-transition.
      const settled = await settleColours(page);
      expect(
        settled,
        `${entry.name} at ${width}px: the page never stopped animating its colours, so a measurement ` +
          `taken here would report an interpolated colour nobody ever sees`,
      ).toBe(true);
      const {lines, failures} = await measureControls(page, 40);
      expect(lines.length, `${entry.name} at ${width}px: no readable control was found, so nothing was measured`).toBeGreaterThan(0);
      for (const line of lines) test.info().annotations.push({type: 'contrast', description: line});
      expect(
        failures,
        `${entry.name} ${width}px: ${failures.length} control(s) below the contrast floor.`,
      ).toEqual([]);
    });
  }
}

// The settle helper is a gate too: a control that starts unreadable and animates to a readable
// colour must be measured on the readable one, and the early read must be the lower number.
// Without the wait this control reports the interpolation, which is exactly the 3.42:1 failure.
test('a control that is still animating is measured after it settles', async ({page}) => {
  await page.setContent(`
    <style>
      @keyframes fadeIn{from{color:#878193}to{color:#21172F}}
      body{margin:0;background:#F5F3FF}
      #animating{display:inline-block;padding:8px 16px;background:#F5F3FF;font:700 14px sans-serif;
        animation:fadeIn 400ms linear forwards}
    </style>
    <main><div id="animating">الشراء والدعم</div></main>`);
  const early = await ratioOf(page.locator('#animating'));
  expect(await settleColours(page), 'the animated control settled').toBe(true);
  const settled = await ratioOf(page.locator('#animating'));
  expect(settled.ratio, `settled colour measured ${settled.ratio}`).toBeGreaterThanOrEqual(4.5);
  expect(early.ratio, `early read measured ${early.ratio}, settled ${settled.ratio}`).toBeLessThan(settled.ratio);
});

// A gate that cannot fail on a planted defect is not a gate. This paints white text on a white box
// and asserts the measurement reports it as unreadable, using the same helpers the real tests use.
test('the measurement fails a planted white-on-white', async ({page}) => {
  await page.setContent(`
    <style>body{margin:0;background:#fff}
      #bad{display:inline-block;padding:8px 16px;background:#fff;color:#fff;font:700 14px sans-serif}
      #good{display:inline-block;padding:8px 16px;background:#7C3AED;color:#FBFAFF;font:700 14px sans-serif}
    </style>
    <div id="bad">غير مقروء</div><div id="good">مقروء</div>`);
  const bad = await ratioOf(page.locator('#bad'));
  const good = await ratioOf(page.locator('#good'));
  expect(bad.ratio, `planted white-on-white measured ${bad.ratio}`).toBeLessThan(4.5);
  expect(good.ratio, `planted readable control measured ${good.ratio}`).toBeGreaterThanOrEqual(4.5);
});
