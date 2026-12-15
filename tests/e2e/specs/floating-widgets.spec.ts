import {test, expect} from '@playwright/test';
import {settle} from './lib/visit';

// The two floating widgets on the public pages: the green WhatsApp button and the purple
// assistant button installed by /embed/gymeg-assistant.js. Both are position:fixed, so on a
// phone they sit on top of the page. Two rules keep that from costing a visitor anything:
//
//   1. They never cover each other, and each one is the top element at its own centre, so a
//      tap lands on the widget the visitor aimed at. Before this, the assistant (pinned to the
//      physical right in both languages) sat on the WhatsApp button in English and left only a
//      sliver of it clickable.
//   2. The assistant's caption - the wide part of the widget, and the part that covered the
//      text of a pricing or feature card at 390 - is not drawn at phone width. The button keeps
//      its aria-label, so it stays named for assistive technology and reachable for a finger.
const PAGES = ['/', '/pricing', '/features', '/en', '/en/pricing', '/en/features'];

const WHATSAPP = 'a[href^="https://wa.me/"]';
const ASSISTANT_BUTTON = '.gymeg-embed__button';
const ASSISTANT_CAPTION = '.gymeg-embed__caption';

// The breakpoint the two widgets use for their phone form (see whatsapp-contact.module.css and
// the embed's own stylesheet).
const PHONE_WIDTH = 480;

for (const path of PAGES) {
  test(`${path} · the two floating widgets never cover each other`, async ({page}, testInfo) => {
    await page.goto(path, {waitUntil: 'domcontentloaded'});

    const whatsapp = page.locator(WHATSAPP).first();
    const assistant = page.locator(ASSISTANT_BUTTON).first();
    await expect(whatsapp, `${path} renders no WhatsApp button`).toBeVisible();
    await expect(assistant, `${path} renders no assistant button`).toBeVisible();
    // The embed installs itself after the page is interactive, so the geometry is read once the
    // widget has had a moment to settle.
    await settle(page, 800);

    const geometry = await page.evaluate(
      ({whatsappSelector, assistantSelector}) => {
        const whatsappNode = document.querySelector<HTMLElement>(whatsappSelector);
        const assistantNode = document.querySelector<HTMLElement>(assistantSelector);
        if (!whatsappNode || !assistantNode) return {missing: true, whatsapp: null, assistant: null, overlapX: 0, overlapY: 0, whatsappOnTop: false, assistantOnTop: false};
        const box = (node: HTMLElement) => node.getBoundingClientRect();
        const w = box(whatsappNode);
        const a = box(assistantNode);
        const onTop = (node: HTMLElement) => {
          const b = box(node);
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return Boolean(hit && (hit === node || node.contains(hit)));
        };
        return {
          missing: false,
          whatsapp: {left: Math.round(w.left), top: Math.round(w.top), right: Math.round(w.right), bottom: Math.round(w.bottom)},
          assistant: {left: Math.round(a.left), top: Math.round(a.top), right: Math.round(a.right), bottom: Math.round(a.bottom)},
          overlapX: Math.round(Math.min(w.right, a.right) - Math.max(w.left, a.left)),
          overlapY: Math.round(Math.min(w.bottom, a.bottom) - Math.max(w.top, a.top)),
          whatsappOnTop: onTop(whatsappNode),
          assistantOnTop: onTop(assistantNode),
        };
      },
      {whatsappSelector: WHATSAPP, assistantSelector: ASSISTANT_BUTTON},
    );

    expect(geometry.missing, `${path} is missing one of the two widgets`).toBe(false);
    const where = `whatsapp ${JSON.stringify(geometry.whatsapp)} assistant ${JSON.stringify(geometry.assistant)} at ${testInfo.project.name}`;
    // Two rectangles miss each other when either axis is clear of the other.
    expect(geometry.overlapX <= 0 || geometry.overlapY <= 0, `${path} · the widgets overlap (${geometry.overlapX}px x ${geometry.overlapY}px): ${where}`).toBe(true);
    expect(geometry.whatsappOnTop, `${path} · the WhatsApp button is covered by something at its centre: ${where}`).toBe(true);
    expect(geometry.assistantOnTop, `${path} · the assistant button is covered by something at its centre: ${where}`).toBe(true);

    // Both stay reachable: the WhatsApp button still carries its destination, and the assistant
    // button keeps a name of its own even when its caption is not drawn.
    await expect(whatsapp, `${path} WhatsApp button lost its wa.me link`).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+/);
    await expect(assistant, `${path} assistant button has no accessible name`).toHaveAttribute('aria-label', /\S/);
  });

  test(`${path} · the assistant caption is dropped on a phone, kept on a wide screen`, async ({page}, testInfo) => {
    await page.goto(path, {waitUntil: 'domcontentloaded'});
    const caption = page.locator(ASSISTANT_CAPTION).first();
    await settle(page, 800);
    const width = page.viewportSize()?.width ?? 0;
    if (width <= PHONE_WIDTH) {
      await expect(caption, `${path} draws the assistant caption at ${width}px, where it covers card text`).toBeHidden();
    } else {
      await expect(caption, `${path} lost the assistant caption at ${width}px`).toBeVisible();
    }
  });
}

// One page, one assistant. The script appends its own node to the document, so a second
// execution (a re-mount, a second tag, a cached copy) used to add a second pill, and a
// client-side move from a public page into the console left the public pill sitting next to
// the console's own assistant button. The file is now idempotent by a marker in the document
// and hands the node back through __gymegAssistantTeardown.
test('the assistant cannot be installed twice, and can be taken away again', async ({page}) => {
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  await expect(page.locator(ASSISTANT_BUTTON).first(), 'the assistant never installed itself').toBeVisible();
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
