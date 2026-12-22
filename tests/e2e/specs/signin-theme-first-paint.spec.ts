import {test, expect} from '@playwright/test';
import {settle} from './lib/visit';

// /sign-in is not inside PublicSite, so PublicThemeSync never mounted there and <html data-theme>
// stayed null on the first paint. Measured on the live build cb3801ae: the page painted light
// (body rgb(245,243,255)) while color-scheme resolved to dark, so the scrollbar and the browser's
// own controls were drawn for a dark page on a light one until somebody pressed the toggle.
//
// The toggle itself worked and flipped both directions, which is exactly why this is asserted
// before anyone touches it: nothing stored, nothing clicked, the first paint a visitor gets.
const PATHS = ['/sign-in', '/sign-in?lang=en'];

function luminance(rgb: string): number {
  const parts = (rgb.match(/\d+/g) ?? []).map(Number);
  const [r, g, b] = parts;
  if (r === undefined || g === undefined || b === undefined) return Number.NaN;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

for (const path of PATHS) {
  test(`${path} declares its theme before anyone touches it`, async ({page}): Promise<void> => {
    await page.addInitScript(() => {
      try {
        localStorage.clear();
      } catch {}
    });
    const response = await page.goto(path, {waitUntil: 'domcontentloaded'});
    expect(response?.status(), `${path} answered with HTTP ${response?.status()}`).toBe(200);
    await settle(page);

    const state = await page.evaluate(() => {
      const bodyBackground = getComputedStyle(document.body).backgroundColor;
      // A transparent body is not a colour: the page's own surface is what the reader sees.
      const surface = bodyBackground === 'rgba(0, 0, 0, 0)' || bodyBackground === 'transparent'
        ? getComputedStyle(document.querySelector('main') ?? document.body).backgroundColor
        : bodyBackground;
      return {
        theme: document.documentElement.dataset.theme ?? null,
        colorScheme: getComputedStyle(document.documentElement).colorScheme,
        background: surface,
      };
    });

    expect(
      state.theme,
      `${path} left <html data-theme> null on the first paint, so the page and the browser's own controls disagree`,
    ).not.toBeNull();
    expect(['light', 'dark'], `${path} <html data-theme> is "${state.theme}"`).toContain(state.theme);
    expect(
      state.colorScheme,
      `${path} color-scheme "${state.colorScheme}" does not name the theme "${state.theme}"`,
    ).toContain(state.theme as string);

    const painted = luminance(state.background);
    const saysLight = state.theme === 'light';
    expect(
      saysLight ? painted > 0.5 : painted < 0.5,
      `${path} says ${state.theme} but paints ${state.background} (luminance ${painted.toFixed(2)})`,
    ).toBe(true);
  });
}
