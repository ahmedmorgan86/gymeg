// The design specification, in one place.
//
// `DESIGN.md` is the reference: it is what Ahmed approved. This module is that document written as
// data, so the things that measure the site and the things that test it cannot disagree about it.
// Before this file there were two answers: `design-gate.mjs` carried its own constants (one family,
// 32/40/48/56/64 heights, 8/12/999 radii, a seven-step size scale) that contradicted the document on
// every axis, and `type-scale.test.mjs` carried the sizes. The gate reported the specification itself
// as a defect, which is the worst kind of check: it generates work that should never be done.
//
// Update DESIGN.md first, then this file, then whatever measures or tests it.

/** The three families and the job each one has. DESIGN.md §2. */
export const FAMILIES = {
  arabic: 'Cairo',
  latinText: 'Inter',
  latinDisplay: 'Montserrat',
};

/** Every family the site may render text in. Anything else is a stray. */
export const ALLOWED_FAMILIES = new Set(Object.values(FAMILIES));

/** Text sizes (DESIGN.md §2, widened 2026-12-19 to the reference's set) and the display pair. */
// The minimum is 13px (DESIGN.md §2, 23 December 2026): below it a field label on a 390 phone
// stops being readable. Every stylesheet is checked against this set, not just the public site's.
export const TEXT_SIZES = new Set(['13px', '14px', '15px', '16px', '18px', '20px', '21px', '24px', '28px']);
export const MIN_TEXT_PX = 13;
export const DISPLAY_SIZES = new Set(['32px', '42px', '46px', '48px']);
export const ALLOWED_FONT_SIZES = new Set([...TEXT_SIZES, ...DISPLAY_SIZES]);

/** Radii. DESIGN.md §4: card 12 (14 on mobile), panel 16, control 11, nav 9, badge 5, modal 20
 *  (15 on mobile), pill 999. A circle is a shape, not a corner, so 50% is allowed and not listed. */
export const RADII = new Set(['5px', '9px', '11px', '12px', '14px', '15px', '16px', '20px', '999px']);
export const RADIUS_EXEMPT = new Set(['50%', '0px']);

/** DESIGN.md §5: every control is at least 44px tall. "Control" is the document's own list: buttons,
 *  inputs, selects, textareas and nav items. A link inside a sentence is not a control, and measuring
 *  it as one would turn prose into a layout problem. */
export const CONTROL_SELECTOR = 'button,input,select,textarea,summary,a[role="button"],nav a';
export const MIN_CONTROL_HEIGHT = 44;

/** The plants the gate must catch. A check that passes on both the good and the broken page is not a
 *  check, so each plant names the value the gate has to report back. */
export const PLANTS = {
  button37: {css: 'button, a[role="button"] { min-height: 37px !important; height: 37px !important; }', mustReport: '37'},
  card10: {css: 'section, article, .card { border-radius: 10px !important; }', mustReport: '10px'},
  size17: {css: 'body * { font-size: 17px !important; }', mustReport: '17px'},
  familyComic: {css: 'body, body * { font-family: "Comic Sans MS", cursive !important; }', mustReport: 'Comic Sans MS'},
};
