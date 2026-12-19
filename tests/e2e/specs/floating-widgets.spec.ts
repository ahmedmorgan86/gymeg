import {test, expect} from '@playwright/test';
import {settle} from './lib/visit';

// The floating assistant on the public pages: the purple button installed by
// /embed/gymeg-assistant.js. It is position:fixed, so it sits on top of the page, and two rules
// keep that from costing a visitor anything:
//
//   1. The visible caption - the wide part of the widget, and the part that covered the text of
//      a pricing or feature card - is not drawn at any width. The button keeps its aria-label,
//      so it stays named for assistive technology and reachable for a finger.
//   2. It is a single 56px circle and the top element at its own centre, so a tap lands on it
//      and the area it covers is as small as a finger target can be.
//
// The green WhatsApp button that used to share the other corner is gone (owner decision,
// 2026-12-17): the hero and the footer both carry that link, and a second copy of it was only
// ever in the way.
const PAGES = ['/', '/pricing', '/features', '/en', '/en/pricing', '/en/features'];
<<<<<<< HEAD
const WITH_PHONE_ENTRY = ['/', '/pricing', '/features', '/en', '/en/pricing', '/en/features'];
=======
>>>>>>> 6e2e184c (ci: the licence reminder job reads the route JSON, not just the status code (#914))

const ASSISTANT_BUTTON = '.gymeg-embed__button';
const ASSISTANT_CAPTION = '.gymeg-embed__caption';

for (const path of PAGES) {
  test(`${path} · one assistant button, named, and nothing floating in the other corner`, async ({page}) => {
    await page.goto(path, {waitUntil: 'domcontentloaded'});
    const assistant = page.locator(ASSISTANT_BUTTON).first();
<<<<<<< HEAD
    // A phone has no room for a floating button over its own text, so the widget does not draw
    // one there (measured on the live 390px page: it covered 1310 px2 of the feature list). The
    // assistant is reachable from the header and from under the hero buttons instead, and those
    // two entries are what this test checks on a narrow screen.
    const narrow = (page.viewportSize()?.width ?? 1280) <= 850;
    if (narrow) {
      await expect(assistant, `${path} still draws a floating assistant button on a phone`).toBeHidden();
      // Every public page carries the two phone entries, so the floating button is never the only
      // way in and never the thing covering the text.
      if (WITH_PHONE_ENTRY.includes(path)) {
        await expect(page.getByTestId('ask-assistant'), `${path} has no assistant entry under the hero on a phone`).toBeVisible();
        await expect(page.getByTestId('assistant-tool'), `${path} has no assistant entry in the header on a phone`).toBeVisible();
      }
    } else {
      await expect(assistant, `${path} renders no assistant button`).toBeVisible();
    }
    // The embed installs itself after the page is interactive, so the geometry is read once the
    // widget has had a moment to settle. A phone draws no button at all, so there is no geometry
    // to read there: its two entries were asserted above.
    await settle(page, 800);
    if (narrow) {
      const floatingWhatsAppNarrow = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('a[href^="https://wa.me/"]')].filter((node) => getComputedStyle(node).position === 'fixed').length);
      expect(floatingWhatsAppNarrow, `${path} still has a floating WhatsApp control`).toBe(0);
      return;
    }
=======
    await expect(assistant, `${path} renders no assistant button`).toBeVisible();
    // The embed installs itself after the page is interactive, so the geometry is read once the
    // widget has had a moment to settle.
    await settle(page, 800);
>>>>>>> 6e2e184c (ci: the licence reminder job reads the route JSON, not just the status code (#914))

    const geometry = await page.evaluate(({assistantSelector, captionSelector}) => {
      const node = document.querySelector<HTMLElement>(assistantSelector);
      if (!node) return {missing: true, box: null, onTop: false, captionDrawn: false};
      const b = node.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      const caption = document.querySelector<HTMLElement>(captionSelector);
      return {
        missing: false,
        box: {left: Math.round(b.left), top: Math.round(b.top), width: Math.round(b.width), height: Math.round(b.height)},
        onTop: Boolean(hit && (hit === node || node.contains(hit))),
        captionDrawn: Boolean(caption && caption.getBoundingClientRect().width > 0),
      };
    }, {assistantSelector: ASSISTANT_BUTTON, captionSelector: ASSISTANT_CAPTION});

    expect(geometry.missing, `${path} is missing the assistant button`).toBe(false);
    const where = `button ${JSON.stringify(geometry.box)} at ${path}`;
    expect(geometry.onTop, `${path} · the assistant button is covered by something at its centre: ${where}`).toBe(true);
    expect(geometry.captionDrawn, `${path} · the assistant caption is drawn again: it is the wide part that covered card text`).toBe(false);
    expect(geometry.box!.width, `${path} · the assistant button is ${geometry.box!.width}px wide, not the 56px circle`).toBe(56);
    expect(geometry.box!.height, `${path} · the assistant button is ${geometry.box!.height}px tall, not the 56px circle`).toBe(56);
    await expect(assistant, `${path} assistant button has no accessible name`).toHaveAttribute('aria-label', /\S/);

    // Nothing else floats in a corner any more: no fixed wa.me control on a public page. The
    // WhatsApp link itself stays, in the hero and in the footer, where it belongs to the copy.
    const floatingWhatsApp = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('a[href^="https://wa.me/"]')].filter((node) => getComputedStyle(node).position === 'fixed').length);
    expect(floatingWhatsApp, `${path} still has a floating WhatsApp control`).toBe(0);
  });
}

// One page, one assistant. The script appends its own node to the document, so a second
// execution (a re-mount, a second tag, a cached copy) used to add a second pill, and a
// client-side move from a public page into the console left the public pill sitting next to
// the console's own assistant button. The file is now idempotent by a marker in the document
// and hands the node back through __gymegAssistantTeardown.
test('the assistant cannot be installed twice, and can be taken away again', async ({page}) => {
  await page.goto('/', {waitUntil: 'domcontentloaded'});
<<<<<<< HEAD
  // Installed, whether or not this viewport draws the floating button: the phone hides the
  // button and keeps the widget, which is what the rest of this test is about.
  await expect(page.locator(ASSISTANT_BUTTON).first(), 'the assistant never installed itself').toBeAttached();
=======
  await expect(page.locator(ASSISTANT_BUTTON).first(), 'the assistant never installed itself').toBeVisible();
>>>>>>> 6e2e184c (ci: the licence reminder job reads the route JSON, not just the status code (#914))
  await settle(page, 800);

  const roots = () => page.evaluate(() => document.querySelectorAll('.gymeg-embed').length);
  const buttons = () => page.evaluate(() => document.querySelectorAll('.gymeg-embed__button').length);
  expect(await roots(), 'more than one assistant root on a public page').toBe(1);

  // A second execution of the same file, the way a re-mount or a second script tag runs it.
  await page.addScriptTag({url: '/embed/gymeg-assistant.js?v=second-run'});
  await settle(page, 500);
  expect(await roots(), 'a second execution added a second assistant root').toBe(1);
  expect(await buttons(), 'a second execution added a second assistant button').toBe(1);

  // And the page that installed it can remove it, which is what a client-side move into the
  // console relies on.
  await page.evaluate(() => {
    const api = (window as unknown as {__gymegAssistantTeardown?: () => void}).__gymegAssistantTeardown;
    if (typeof api === 'function') api();
  });
  expect(await roots(), 'teardown left the assistant root in the document').toBe(0);
});
