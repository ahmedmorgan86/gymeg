// The sidebar / rail state grid.
//
// This exists because a defect reached the user that only appears in one combination of
// shell state: an item losing its icon while it is the active one. Every cell below is a
// combination of width, language, collapsed rail, active item and drawer state. Each cell
// is checked for geometry that must hold (an icon exists, sits inside its row, never
// overlaps or clips its label) and then compared against a committed screenshot, so a
// change in one cell that nobody looked at still fails the build.
import {test, expect, type Page} from '@playwright/test';
import {bundle} from '../bundle.mjs';
import {serveBundle} from '../serve.mjs';

type Servers = {rtl: {url: string; close: () => Promise<void>}; ltr: {url: string; close: () => Promise<void>}};
let servers: Servers;

const ASSISTANT = {'process.env.NEXT_PUBLIC_GYMOS_ASSISTANT': '"1"'};

test.beforeAll(async () => {
  const rtl = await serveBundle(await bundle('workspace.tsx', {define: ASSISTANT}), {lang: 'ar', dir: 'rtl'});
  const ltr = await serveBundle(await bundle('workspace.tsx', {define: ASSISTANT}), {lang: 'en', dir: 'ltr'});
  servers = {rtl, ltr};
});

test.afterAll(async () => {
  await servers?.rtl.close();
  await servers?.ltr.close();
});

type Cell = {
  name: string;
  lang?: 'ar' | 'en';
  rail?: boolean;
  role?: string;
  textSize?: 'large' | 'extra';
  /** click the first item of group n, making that group's item the active one */
  activeGroup?: number;
  /** expand every collapsed group so the full menu is on screen */
  expandAll?: boolean;
  /** click the last nav item */
  activeLast?: boolean;
  /** open the mobile drawer */
  drawer?: boolean;
  /** hover nav item n (rail tooltips) */
  hover?: number;
  viewport?: {width: number; height: number};
};

const CELLS: Cell[] = [
  {name: 'expanded-ar-default'},
  {name: 'expanded-ar-all-groups-open', expandAll: true, viewport: {width: 1280, height: 1500}},
  {name: 'expanded-en-default', lang: 'en'},
  {name: 'expanded-ar-text-large', textSize: 'large', expandAll: true, viewport: {width: 1280, height: 1500}},
  {name: 'expanded-ar-no-active-item', role: 'coach'},
  {name: 'rail-ar-default', rail: true},
  {name: 'rail-ar-last-active', rail: true, activeLast: true},
  {name: 'rail-ar-tooltip', rail: true, hover: 2},
  {name: 'rail-en-default', rail: true, lang: 'en'},
  {name: 'drawer-ar-closed', drawer: false},
  {name: 'drawer-ar-open', drawer: true},
];

async function open(page: Page, cell: Cell) {
  const server = cell.lang === 'en' ? servers.ltr : servers.rtl;
  await page.addInitScript(([lang, rail]) => {
    localStorage.setItem('gymos.language', lang as string);
    localStorage.setItem('gymos.rail', rail as string);
  }, [cell.lang ?? 'ar', cell.rail ? '1' : '0']);
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto(`${server.url}?role=${cell.role ?? 'owner'}`);
  await page.waitForSelector('.sidebar nav button', {timeout: 30_000});
  await page.evaluate(async () => {
    await document.fonts.ready;
    const style = document.createElement('style');
    style.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
    document.head.appendChild(style);
  });
  if (cell.textSize) {
    await page.evaluate((size) => document.documentElement.setAttribute('data-text-size', size), cell.textSize);
  }
  await page.waitForTimeout(250);
}

async function apply(page: Page, cell: Cell) {
  if (cell.expandAll) {
    const closed = page.locator('.nav-group:not([open]) > summary');
    for (let i = await closed.count(); i > 0; i--) await closed.first().click();
  }
  if (typeof cell.activeGroup === 'number') {
    await page.locator('.nav-group').nth(cell.activeGroup).locator('button').first().click();
  }
  if (cell.activeLast) {
    // the last item lives in a collapsed group; activating it is a state change, not a click on screen
    await page.locator('.sidebar nav button').last().evaluate((el) => (el as HTMLElement).click());
  }
  if (cell.drawer) await page.locator('.mobile-menu').click();
  if (typeof cell.hover === 'number') await page.locator('.sidebar nav button').nth(cell.hover).hover();
  // a focused button draws a focus ring and a resting pointer draws hover styles; both
  // depend on how the click arrived, so neither belongs in a screenshot
  if (typeof cell.hover !== 'number') await page.mouse.move(1, 1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(400);
}

/** Geometry that must hold in every cell, whatever it looks like. */
async function problems(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const aside = document.querySelector('aside.sidebar') as HTMLElement | null;
    if (!aside) return ['no sidebar on the page'];
    const shell = document.querySelector('.app-shell') as HTMLElement;
    const rail = shell.classList.contains('rail');
    const ar = aside.getBoundingClientRect();
    if (aside.scrollWidth > aside.clientWidth + 1) {
      out.push(`sidebar scrolls horizontally (${aside.scrollWidth} > ${aside.clientWidth})`);
    }
    const buttons = [...aside.querySelectorAll('nav button')] as HTMLElement[];
    if (!buttons.length) out.push('the menu has no items');
    for (const b of buttons) {
      const label = b.getAttribute('aria-label') || '(unlabelled item)';
      const br = b.getBoundingClientRect();
      if (!br.width || !br.height) {
        out.push(`${label}: row has no box`);
        continue;
      }
      const svg = b.querySelector('svg') as SVGElement | null;
      if (!svg) {
        out.push(`${label}: no icon`);
        continue;
      }
      const sr = svg.getBoundingClientRect();
      if (!sr.width || !sr.height) out.push(`${label}: icon has no size`);
      if (sr.left < br.left - 1 || sr.right > br.right + 1) out.push(`${label}: icon sits outside its row`);
      if (sr.left < ar.left - 1 || sr.right > ar.right + 1) out.push(`${label}: icon sits outside the sidebar`);
      if (Number(getComputedStyle(svg).opacity) < 0.99) out.push(`${label}: icon is not fully opaque`);
      if (getComputedStyle(svg).visibility === 'hidden' || getComputedStyle(svg).display === 'none') out.push(`${label}: icon is hidden`);
      const title = b.querySelector('.nav-title') as HTMLElement | null;
      const shown = title && getComputedStyle(title).display !== 'none';
      if (title && shown) {
        const tr = title.getBoundingClientRect();
        if (!title.textContent?.trim()) out.push(`${label}: label is empty`);
        if (tr.width > 0 && sr.right > tr.left + 1 && sr.left < tr.right - 1) out.push(`${label}: icon overlaps the label`);
        if (title.scrollWidth > title.clientWidth + 1) {
          out.push(`${label}: label is clipped (${title.scrollWidth} > ${title.clientWidth})`);
        }
      } else if (!rail) {
        out.push(`${label}: label is hidden outside the rail`);
      }
      if (rail) {
        const off = (sr.left + sr.right) / 2 - (br.left + br.right) / 2;
        if (Math.abs(off) > 3) out.push(`${label}: icon is not centred in the rail (${Math.round(off)}px off)`);
      }
    }
    return out;
  });
}

for (const cell of CELLS) {
  test(`sidebar grid: ${cell.name}`, async ({page}, testInfo) => {
    const desktopOnly = cell.viewport?.width === 1280 || (!cell.drawer && !cell.viewport);
    if (testInfo.project.name === 'mobile-390' && desktopOnly && !cell.name.startsWith('drawer')) {
      test.skip(true, 'desktop cell, covered by the desktop-1280 project');
    }
    if (cell.viewport) await page.setViewportSize(cell.viewport);
    await open(page, cell);
    await apply(page, cell);

    expect(await problems(page)).toEqual([]);

    // Only the shell is compared. The page behind it renders live panels whose numbers and
    // timestamps change between runs, and a screenshot that changes for reasons of its own
    // teaches people to ignore failures.
    await expect(page.locator('aside.sidebar')).toHaveScreenshot(`${cell.name}-${testInfo.project.name}.png`);
  });
}

test('rail tooltip stays on screen in both directions', async ({page}, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-390', 'no rail on the mobile drawer');
  await open(page, {name: 'tooltip', rail: true});
  const items = page.locator('.sidebar nav button');
  const total = await items.count();
  // first, a middle and the last item: enough to catch a tooltip that escapes the edge
  for (const i of [...new Set([0, 1, Math.floor(total / 2), total - 2, total - 1])]) {
    await items.nth(i).hover();
    const tip = page.locator('.rail-tip');
    await expect(tip).toBeVisible();
    const box = await tip.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
  }
});
