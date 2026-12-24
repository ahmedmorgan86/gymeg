// The sidebar / rail state grid.
//
// This exists because a defect reached the user that only appears in one combination of
// shell state: an item losing its icon while it is the active one. Every cell below is a
// combination of width, language, collapsed rail, active item and drawer state. Each cell
// is checked for geometry that must hold (an icon exists, sits inside its row, never
// overlaps or clips its label) and then compared against a committed screenshot, so a
// change in one cell that nobody looked at still fails the build.
import {readFileSync} from 'node:fs';
import {test, expect, type Page} from '@playwright/test';

test.use({deviceScaleFactor: 1});

// global-setup.ts starts one bundled server per direction and writes their URLs here.
const servers: {rtl: string; ltr: string} = JSON.parse(readFileSync('test-results/servers.json', 'utf8'));

type Cell = {
  name: string;
  lang?: 'ar' | 'en';
  rail?: boolean;
  role?: string;
  textSize?: 'large' | 'extra';
  /** apply a club custom design (own colours and a larger base font) */
  design?: boolean;
  /** tap a nav item while the mobile drawer is open: 'active' is the item already selected */
  tap?: 'active' | 'other';
  /** screenshot the moment the tap lands, before anything settles */
  immediate?: boolean;
  /** click the first item of group n, making that group's item the active one */
  activeGroup?: number;
  /** expand every collapsed group so the full menu is on screen */
  expandAll?: boolean;
  /** click the last nav item */
  activeLast?: boolean;
  /** open the mobile drawer */
  drawer?: boolean;
  /** hover nav item n in the expanded menu, or rail group n (which opens its flyout) */
  hover?: number;
  viewport?: {width: number; height: number};
};

const CELLS: Cell[] = [
  {name: 'expanded-ar-default'},
  {name: 'expanded-ar-all-groups-open', expandAll: true, viewport: {width: 1280, height: 1500}},
  {name: 'expanded-en-default', lang: 'en'},
  {name: 'expanded-ar-text-large', textSize: 'large', expandAll: true, viewport: {width: 1280, height: 1500}},
  {name: 'expanded-ar-text-extra', textSize: 'extra', expandAll: true, viewport: {width: 1280, height: 1700}},
  {name: 'expanded-ar-club-design', design: true, expandAll: true, viewport: {width: 1280, height: 1500}},
  {name: 'expanded-ar-no-active-item', role: 'coach'},
  {name: 'rail-ar-default', rail: true},
  {name: 'rail-ar-last-active', rail: true, activeLast: true},
  {name: 'rail-ar-flyout-open', rail: true, hover: 2},
  {name: 'rail-en-default', rail: true, lang: 'en'},
  {name: 'drawer-ar-closed', drawer: false},
  {name: 'drawer-ar-open', drawer: true},
  {name: 'drawer-ar-tap-active', drawer: true, tap: 'active', immediate: true},
  {name: 'drawer-ar-tap-other-group', drawer: true, tap: 'other', immediate: true},
  {name: 'drawer-ar-after-tap', drawer: true, tap: 'other'},
];

async function open(page: Page, cell: Cell) {
  const server = cell.lang === 'en' ? servers.ltr : servers.rtl;
  await page.addInitScript(([lang, rail]) => {
    localStorage.setItem('gymos.language', lang as string);
    localStorage.setItem('gymos.rail', rail as string);
    localStorage.setItem('gymos.text-size', 'normal');
  }, [cell.lang ?? 'ar', cell.rail ? '1' : '0']);
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto(`${server}?role=${cell.role ?? 'owner'}${cell.design ? '&design=1' : ''}`);
  await page.waitForSelector('.sidebar nav button', {timeout: 30_000});
  // A screenshot compared against a baseline is only meaningful if the same font drew both. The
  // runner has failed to install Chromium and to save its cache on the same job that produced nine
  // "sidebar" differences in which every glyph moved and no element did - a fallback font, not a
  // layout change. So the font is loaded and then asserted, and a fallback render fails here, by
  // name, instead of pretending to be a regression in the sidebar.
  await page.evaluate(async () => {
    await document.fonts.load('600 16px Cairo');
    await document.fonts.ready;
  });
  const cairo = await page.evaluate(() => document.fonts.check('600 16px Cairo'));
  expect(cairo, 'the Cairo webfont must be loaded before a screenshot is compared').toBe(true);
  await page.evaluate(async (pinDrawer) => {
    await document.fonts.ready;
    const style = document.createElement('style');
    style.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}';
    if (pinDrawer) style.textContent += 'html{zoom:1!important;-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}';
    document.head.appendChild(style);
  }, cell.name === 'drawer-ar-open');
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
  if (cell.activeLast && cell.rail) {
    // in the rail the last page lives in the last group's panel: open that group and pick its
    // last page, which is the state change this cell is about
    await page.locator('.rail-group-btn').last().hover();
    await page.locator('.rail-flyout [role="menuitem"]').last().click();
  } else if (cell.activeLast) {
    // the last item lives in a collapsed group; activating it is a state change, not a click on screen
    await page.locator('.sidebar nav button').last().evaluate((el) => (el as HTMLElement).click());
  }
  if (cell.drawer) await page.locator('.mobile-menu').click();
  if (cell.tap === 'active') {
    // the item he taps is the one already selected: the case where the icons vanished
    await page.locator('.sidebar nav button.active').evaluate((el) => (el as HTMLElement).click());
    return;
  }
  if (cell.tap === 'other') {
    await page.locator('.nav-group').nth(2).locator('button').first().evaluate((el) => (el as HTMLElement).click());
    if (cell.immediate) return;
  }
  if (typeof cell.hover === 'number') {
    // in the rail the hover targets are the five group icons, each of which opens a flyout
    const target = cell.rail ? page.locator('.rail-group-btn') : page.locator('.sidebar nav button');
    await target.nth(cell.hover).hover();
  }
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
      // Name the widest children: "the sidebar scrolls" alone sends the next person hunting
      // through every row for the one box that is too wide.
      // Both edges: the shell is right-to-left, so overflow spills to the left of the box.
      const wide = ([...aside.querySelectorAll('*')] as HTMLElement[])
        .map((el) => ({el, r: el.getBoundingClientRect()}))
        .filter(({r}) => r.width > 0 && (r.left < ar.left - 1 || r.right > ar.right + 1 || r.width > aside.clientWidth + 1))
        .sort((a, b) => b.r.width - a.r.width)
        .slice(0, 4)
        .map(({el, r}) => {
          const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
          const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
          const over = Math.max(ar.left - r.left, r.right - ar.right);
          return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} w=${Math.round(r.width)} over=${Math.round(over)} "${text}"`;
        });
      out.push(`sidebar scrolls horizontally (${aside.scrollWidth} > ${aside.clientWidth}) widest: ${wide.join(' | ') || 'no child past the edge'}`);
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
    if (rail) {
      // The rail shows one icon per group. They all have to be reachable without scrolling,
      // which is the whole point of the group icons: a club with 25 pages used to push the
      // last groups below the fold.
      const groups = [...aside.querySelectorAll('.rail-nav .rail-group-btn')] as HTMLElement[];
      if (!groups.length) out.push('the rail has no group icons');
      if (aside.scrollHeight > aside.clientHeight + 1) {
        out.push(`the rail scrolls vertically (${aside.scrollHeight} > ${aside.clientHeight}): a group icon is below the fold`);
      }
      for (const g of groups) {
        const gr = g.getBoundingClientRect();
        const label = g.getAttribute('aria-label') || '(unlabelled group)';
        if (gr.top < ar.top - 1 || gr.bottom > ar.bottom + 1) out.push(`group ${label}: icon sits outside the visible rail`);
        if (gr.top < -1 || gr.bottom > window.innerHeight + 1) out.push(`group ${label}: icon is off screen`);
      }
      const flyout = document.querySelector('.rail-flyout') as HTMLElement | null;
      if (flyout) {
        const fr = flyout.getBoundingClientRect();
        const rtl = getComputedStyle(aside).direction === 'rtl';
        if (rtl ? fr.right > ar.left + 1 : fr.left < ar.right - 1) out.push('the flyout covers the rail');
        if (fr.top < -1 || fr.bottom > window.innerHeight + 1) out.push('the flyout runs off the viewport');
        if (!flyout.querySelector('[role="menuitem"]')) out.push('the open flyout lists no pages');
      }
    }
    return out;
  });
}

for (const cell of CELLS) {
  test(`sidebar grid: ${cell.name}`, async ({page}, testInfo) => {
    const drawerCell = Boolean(cell.drawer);
    if (testInfo.project.name === 'mobile-390' && !drawerCell) {
      test.skip(true, 'desktop cell, covered by the desktop-1280 project');
    }
    if (testInfo.project.name !== 'mobile-390' && drawerCell) {
      test.skip(true, 'drawer cell, covered by the mobile-390 project');
    }
    if (cell.viewport) await page.setViewportSize(cell.viewport);
    await open(page, cell);
    if (drawerCell) {
      // Before anything clicks it: is the menu button there, visible, where, and what is on top of
      // it? A click that times out says only "not actionable", which is why this prints the numbers
      // the decision needs instead of leaving a 45-second silence in the log.
      const menuButton = page.locator('.mobile-menu');
      const menuCount = await menuButton.count();
      const menuVisible = menuCount > 0 ? await menuButton.first().isVisible() : false;
      const menuBox = menuVisible ? await menuButton.first().boundingBox() : null;
      const onTop = menuBox
        ? await page.evaluate(({ x, y }) => {
            const el = document.elementFromPoint(x, y);
            return el ? el.tagName + '.' + (el.getAttribute('class') ?? '') : 'nothing';
          }, { x: menuBox.x + menuBox.width / 2, y: menuBox.y + menuBox.height / 2 })
        : 'no box';
      console.log(`menu button (${cell.name}): count=${menuCount} visible=${menuVisible} box=${JSON.stringify(menuBox)} onTop=${onTop}`);
      expect(menuVisible, `the menu button must be visible at this width (count=${menuCount}, box=${JSON.stringify(menuBox)}, onTop=${onTop})`).toBe(true);
    }
    await apply(page, cell);

    if (cell.name === 'drawer-ar-open') {
      const drawer = page.locator('aside.sidebar.open');
      const active = drawer.locator('nav button[aria-current="page"]');
      await expect(active).toHaveCount(1);
      await expect(active).toHaveAccessibleName('إدارة الأعضاء والحضور');
      const search = drawer.locator('.section-search');
      await expect(search.getByText('ابحث عن قسم', {exact: true})).toBeVisible();
      await expect(search.getByRole('searchbox')).toHaveAttribute('placeholder', 'اسم القسم');
      await expect(search.locator('svg')).toBeVisible();
      expect(await page.evaluate(() => ({
        dpr: devicePixelRatio,
        zoom: getComputedStyle(document.documentElement).zoom,
        readingScale: getComputedStyle(document.documentElement).getPropertyValue('--reading-scale').trim(),
      }))).toEqual({dpr: 1, zoom: '1', readingScale: '1'});
    }

    expect(await problems(page)).toEqual([]);

    // Only the shell is compared. The page behind it renders live panels whose numbers and
    // timestamps change between runs, and a screenshot that changes for reasons of its own
    // teaches people to ignore failures.
    await expect(page.locator('aside.sidebar')).toHaveScreenshot(`${cell.name}-${testInfo.project.name}.png`);
  });
}

test('rail groups: one icon per group, all on screen, each opening its own page list', async ({page}, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-390', 'the rail does not exist in the phone drawer');
  await open(page, {name: 'rail-groups', rail: true});
  const groups = page.locator('.rail-group-btn');
  const count = await groups.count();
  // the eight section groups, not the 25 pages that used to be listed here
  expect(count).toBe(8);
  const viewport = page.viewportSize()!;
  for (let i = 0; i < count; i++) {
    const box = (await groups.nth(i).boundingBox())!;
    // every group icon is on screen at once, at the default 1280x800 window
    expect(box.y).toBeGreaterThanOrEqual(-1);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  }
  const railBox = (await page.locator('aside.sidebar').boundingBox())!;
  const menu = page.locator('.rail-flyout');
  for (let i = 0; i < count; i++) {
    await groups.nth(i).hover();
    await expect(menu).toBeVisible();
    await expect(groups.nth(i)).toHaveAttribute('aria-expanded', 'true');
    const items = menu.locator('[role="menuitem"]');
    expect(await items.count()).toBeGreaterThan(0);
    const box = (await menu.boundingBox())!;
    // the panel sits beside the rail, never over it, and never off the screen
    expect(box.x + box.width).toBeLessThanOrEqual(railBox.x + 1);
    expect(box.y).toBeGreaterThanOrEqual(-1);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    // one committed baseline for the panel itself: a flyout that loses its icons or its
    // active highlight looks the same to every geometry assertion
    if (i === 1) await expect(menu).toHaveScreenshot('rail-flyout-members-desktop-1280.png');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(groups.nth(i)).toHaveAttribute('aria-expanded', 'false');
  }
});

test('rail groups: the active group stays filled and the current page keeps its highlight in the panel', async ({page}, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-390', 'the rail does not exist in the phone drawer');
  await open(page, {name: 'rail-active-group', rail: true});
  const groups = page.locator('.rail-group-btn');
  // hovering the Members group opens its panel; pick a page from it, which makes that
  // group the filled one. (Clicking the group icon itself would toggle the hover-opened
  // panel shut, so the pointer never clicks the icon.)
  await groups.nth(1).hover();
  const menu = page.locator('.rail-flyout');
  await expect(menu).toBeVisible();
  const target = menu.locator('[role="menuitem"]').nth(1);
  const label = (await target.innerText()).trim();
  await target.click();
  await expect(menu).toBeHidden();
  await expect(groups.nth(1)).toHaveClass(/active/);
  // reopen it: the page just chosen is highlighted inside the panel
  await groups.nth(1).hover();
  await expect(menu).toBeVisible();
  await expect(menu.locator('[role="menuitem"].active')).toHaveCount(1);
  expect((await menu.locator('[role="menuitem"].active').innerText()).trim()).toBe(label);
});
