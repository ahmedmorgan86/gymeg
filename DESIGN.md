---
name: GymEG
version: "1.0"
updated: "2026-12-18"
source: "values read from the repository at commit HEAD on 2026-12-18"
colors:
  brand:
    primary: "#7C3AED"
    electric: "#A855F7"
    primary-hover-start: "#6D28D9"
    primary-hover-end: "#9333EA"
    nav-active-end: "#8B30E8"
  dark:
    background: "#12101C"
    panel: "#1B1729"
    panel-raised: "#241E35"
    text: "#F5F3FF"
    muted: "#B2A9C5"
    line: "#7C3AED20"
    on-accent: "#FBFAFF"
  light:
    background: "#F5F3FF"
    panel: "#FCFCFE"
    panel-raised: "#F0ECFA"
    text: "#21172F"
    muted: "#675B77"
    line: "#7C3AED20"
    on-accent: "#FBFAFF"
  ink: "#242338"
  paper: "#FCFCFE"
  state:
    success: "#22C55E"
    success-text-light: "#15803D"
    danger: "#EF4444"
    danger-text-light: "#B91C1C"
    warning: "#F97316"
    warning-text-light: "#C2410C"
typography:
  font-arabic:
    fontFamily: Cairo
    weights: [400, 500, 600, 700, 800]
    letterSpacing: normal
  font-latin-text:
    fontFamily: Inter
  font-latin-display:
    fontFamily: Montserrat
  # 23 December 2026: the minimum is 13px. A field label at 11px on a 390 phone is not readable,
  # and 18 files carried hand-written sizes below it (10, 10.5, 11, 11.5, 12) next to 13.5/14.5/19/23.
  # Everything below 13 became 13; the strays moved to the nearest step, ties downward.
  text-scale: ["13px", "14px", "15px", "16px", "18px", "20px", "21px", "24px", "28px"]
  display-scale: ["32px", "42px", "46px", "48px"]
  heading-arabic:
    lineHeight: 1.6
    fontWeight: 800
  heading-english:
    lineHeight: 1.2
  body:
    fontSize: 16px
    lineHeight: 1.75
rounded:
  card: 12px
  card-mobile: 14px
  panel: 16px
  control: 11px
  nav-item: 9px
  badge: 5px
  modal: 20px
  modal-mobile: 15px
  pill: 999px
spacing:
  base: 4px
  layout: [8, 16, 24, 32]
  card-padding: 22px
  card-padding-mobile: 20px
  control-padding: 11px 13px
  field-gap: 8px
shadow:
  light: none
  dark: "0 12px 40px rgba(36,35,56,0.14)"
  button: "0 4px 16px rgba(124,58,237,0.15)"
  modal: "0 24px 100px rgba(36,35,56,0.53)"
motion:
  press: 140ms
  field: 120ms
  enter: 180ms
  confirm: 260ms
  press-shift: 1px
focus:
  ring: "2px solid #7C3AED"
  offset: 2px
  halo: "0 0 0 6px rgba(124,58,237,0.14)"
touch:
  min-height: 44px
  icon-hit-area: "inset -9px"
---

# GymEG DESIGN.md

**ملخص بالعربي (لصاحب المشروع):** الملف ده بيحوّل قواعد التصميم اللي عندنا في الكود
واللي اتكررت في إصلاحاتنا لملف واحد بيقراه أي وكيل برمجة. كل قيمة مكتوبة جنبها الملف اللي
اتاخدت منه. القيم الحقيقية: البنفسجي `#7C3AED` والفاتح `#A855F7`، الفونت كايرو للعربي،
أربع مقاسات نص (14/16/20/28) وثلاثة مقاسات عناوين (32/42/46)، هدف لمس 44px، حركة 140ms،
مسافة تحت الصفحة 112px عشان مساعد GymEG. الحاجة اللي محتاجة قراره: المسافات في الكود
مش على مقياس 8 دلوقتي (22/20/18 موجودة)، والملف بيقول للمقاس الجديد 8/16/24/32.

## Why this file exists

GymEG's screens are written mostly by coding agents. Rules that live only in a chat, a
review comment or one CSS file get lost on the next screen. This file gives an agent the
exact tokens and the reason behind them, so a new screen comes out looking like the
existing ones instead of being corrected afterwards.

If this file and the code disagree, the code wins for an existing screen and this file is
the bug to fix. Do not invent a value that is not in the front matter.

## 1. Colour

Two modes, one palette. Dark is the app default; light is a first-class mode, not an
inversion.

- Brand: `--pt-primary: #7C3AED`, `--pt-electric: #A855F7` — `app/gymeg-design.css`.
- Dark: background `#12101C`, panel `#1B1729`, raised `#241E35`, text `#F5F3FF`,
  muted `#B2A9C5` — `app/gymeg-design.css`.
- Light: background `#F5F3FF`, panel `#FCFCFE` (`--paper`), raised `#F0ECFA`,
  text `#21172F`, muted `#675B77`, line `#7C3AED20` — `app/gymeg-design.css`
  (`[data-color-mode=light]`).
- Ink and paper: `--ink: #242338`, `--paper: #FCFCFE` — `app/globals.css` `:root`.
- State colours: success `#22C55E`, danger `#EF4444`, warning `#F97316`. Badge and text
  use the darker text variants in light mode (`#15803D`, `#B91C1C`, `#C2410C`) and the
  bright ones in dark — `app/gymeg-design.css`.
- Per-club theming is a product feature, not a hack: `--club-accent`, `--club-radius`,
  `--club-button-radius`, `--club-accent-text` override the defaults and must keep
  working on every new screen — `app/gymeg-design.css`.
- Text on the accent is `--on-accent: #FBFAFF`, never pure white — `app/globals.css`.

## 2. Type

- Arabic and Latin UI text: **Cairo**. Cairo is loaded from `/fonts/cairo-N-ar.woff2` at
  weights 400/500/600/700/800 — `app/globals.css` (`@font-face` block) and
  `public/fonts/cairo.css`.
- Latin body: Inter. Latin display (h1/h2 and the brand word): Montserrat —
  `app/gymeg-design.css` `@font-face`, `body`, `.brand-word`.
- Body stack is `Inter, Cairo, sans-serif`; Arabic switches to `Cairo, Inter, sans-serif`
  through `html[lang=ar]`, `[lang=ar]`, `[dir=rtl]` — `app/gymeg-design.css`.
- **Scale is closed.** Text sizes are 14/16/20/28 only; headings take the display pair
  32/42/46. A new size is a bug, and `tests/type-scale.test.mjs` fails the build for one —
  `app/globals.css` (typography block, 2026-12-17), `tests/type-scale.test.mjs`.
- Line height: English headings 1.2, Arabic headings 1.5–1.6. At 32–46px Arabic
  descenders and dots clip at 1.2, so the taller leading is deliberate — `app/globals.css`.
- Headings are weight 800 with `letter-spacing: -.02em` in Latin only —
  `app/gymeg-design.css`.
- **No letter-spacing in Arabic at all.** Tracking breaks the joins between letters and
  reads as damaged text: `[dir="rtl"] *{letter-spacing:normal!important}` — `app/globals.css`.
- `--reading-scale` multiplies every font size; new text must be written
  `calc(<size> * var(--reading-scale,1))` so the accessibility scale keeps working —
  `app/globals.css`.
- Mobile: inputs are 16px at ≤700px so iOS does not zoom — `app/gymeg-design.css`.

## 3. Space

- Base unit 4px. Layout steps: 8 / 16 / 24 / 32. Compact rows inside cards: 10 / 12 / 14.
- Measured today: card padding 22px, stat card 18px 20px, control padding 11px 13px,
  mobile card 20px — `app/globals.css`, `app/gymeg-design.css`.
- Known drift: the code also carries 18px and 22px gaps that are not on the 8 grid. New
  work uses 8/16/24/32; do not add more odd values.
- Same padding in every card on a screen; the same gap between a number and its label
  everywhere; card and table edges on one line; larger gaps between sections than inside
  them (owner's rule, `ui-design-rules`).

## 4. Radius, border, shadow

- Radius: card 12px, card on mobile 14px, panel token 16px (`--pt-radius`), control 11px
  (`--pt-control-radius`), nav item 9px, badge 5px, modal 20px (15px on mobile), pill
  999px — `app/globals.css`, `app/gymeg-design.css`.
- Borders are 1px in `--line`; the line colour is brand purple at 12.5% alpha in light
  mode (`#7C3AED20`) — `app/gymeg-design.css`.
- Shadows: light mode uses none (`--shadow: none`); dark mode uses
  `0 12px 40px rgba(36,35,56,.14)`; the modal uses `0 24px 100px rgba(36,35,56,.53)` —
  `app/globals.css`, `app/gymeg-design.css`.
- No glow: no coloured shadow outside the button's own `0 4px 16px rgba(124,58,237,.15)`
  and the brand mark's `0 5px 12px #8258ef26` — `app/gymeg-design.css`, `app/globals.css`.

## 5. Motion

- Durations: 140ms for the common case, 120ms for field borders, 180ms for a section
  arriving, 260ms for a success confirmation — `app/globals.css`, `app/gymeg-design.css`.
- Press feedback is a 1px downward shift; a primary button does not lift or change size on
  hover (`transform: none`) — `app/gymeg-design.css`.
- `@media (prefers-reduced-motion: reduce)` removes all animation and transition —
  `app/gymeg-design.css`.
- Rule of weight: motion is a light touch in the app and the admin panel, richer only on
  the public site (owner's rule, `gymeg-ui-motion`).

## 6. Direction, numerals, language

- Layout is built on logical properties: `inset-inline-start`, `border-inline-end`,
  `margin-inline-start`. Never a physical `left`/`right` for anything that must mirror —
  `app/globals.css`, `app/gymeg-design.css`.
- **Digits are Latin in both languages.** Money and dates format through
  `Intl.NumberFormat('ar-EG-u-nu-latn')` / `Intl.DateTimeFormat('ar-EG-u-nu-latn')` —
  `app/member/member-app.tsx`, `app/reports-page.tsx`, `app/windows-install/page.tsx`.
  Owner's rule: «الارقام كلها انجليزي» (2026-12-11).
- Numbers, prices and stat values are `font-variant-numeric: tabular-nums`, and stat
  figures are `direction: ltr; text-align: start` so a column lines up and the number is
  never reordered — `app/globals.css` (`.stat-card>strong`, `.stat-num`), table rules.
- Every screen exists in Arabic and English; both are written, not machine-translated at
  render time. Arabic has no uppercase, so a tracked uppercase header stays as written —
  `app/globals.css` (table rules).

## 7. Screen rules

Rules learned from real corrections. Each one exists because a screen failed without it.

- **Touch target 44px minimum.** Buttons, inputs, selects, textareas and nav items carry
  `min-height: 44px`; an icon-only control gets an invisible hit area with `::after`
  `inset: -9px` — `app/globals.css`, `app/gymeg-design.css`.
- **The keyboard must not squeeze the form.** Full-height surfaces use `dvh`, not `vh`
  (`min-height: 100dvh` — `app/member/member-design.css`), modals cap at
  `max-height: calc(100dvh - 28px)` — `app/globals.css`. Where iOS draws the keyboard over
  the layout viewport, measure the covered height from `visualViewport` and lift the
  surface by it, as the assistant sheet does with `--assistant-keyboard` —
  `app/assistant-panel.tsx`. Two-column form rows collapse to one column at ≤700px
  instead of splitting under a keyboard — `app/globals.css` (`.feature-panel`).
- **Arabic text is never clipped.** Nav titles and section labels wrap
  (`white-space: normal`, `overflow-wrap: break-word`) rather than ellipsize; a name that
  must truncate gets one ellipsis, never a half-joined letter — `app/globals.css`
  (sidebar nav), `app/member/member-design.css` (club name in the header). No
  `line-clamp` on Arabic labels.
- **Errors are Arabic sentences, not codes.** A failed action shows what happened and what
  to do, with no internal identifier (`digestMismatch`, `limit`, HTTP status) in the text;
  codes stay in logs — pattern in `app/backup-panel.tsx` (`t('...')` full sentences).
- **Focus is always visible.** 2px ring plus a 6px soft halo on every field; the ring is
  never removed without a replacement — `app/globals.css` (form rules, 2026-12-17).
- **Nothing hides under the assistant.** Page content ends with
  `padding-bottom: calc(112px + env(safe-area-inset-bottom))`, and a toast lifts above the
  open sheet — `app/globals.css`.
- **Print is a real output.** `@media print` forces paper background, `#12101C` text and
  `#7C3AED` primary — `app/globals.css`.
- **Icons:** one stroke weight per set (sidebar uses 1.65), Lucide only
  (`lucide-react`, `package.json`), no emoji as a UI icon.

## 8. Component defaults

| Element | Rule | Source |
| --- | --- | --- |
| Primary button | Gradient `105deg #7C3AED → #A855F7`, radius 11px, min-height 44px, shadow `0 4px 16px #7c3aed26`, hover `#6D28D9 → #9333EA` | `app/gymeg-design.css` |
| Secondary button | `--surface-soft` fill, 1px `--line` border, hover tint `#a855f766` | `app/gymeg-design.css` |
| Field | `--surface-soft` fill, 1px `--line`, radius 11px, padding 11px 13px, min-height 44px, 16px on mobile | `app/gymeg-design.css` |
| Card | `--surface`, 1px `--line`, radius 12px (14px mobile), padding 22px (20px mobile) | `app/globals.css` |
| Table | No cell grid, one 1px line between rows, header 14px 700 uppercase muted, tabular figures | `app/globals.css` (table rules, 2026-12-17) |
| Badge | Radius 5px, padding 4px 8px, 11px 600, state colour at 8–9% alpha fill | `app/globals.css` |
| Modal | `--surface`, radius 20px, 1px `#a855f730`, backdrop `#090711b8` + `blur(5px)` | `app/gymeg-design.css` |
| Toast | `--pt-panel-raised`, 1px `#a855f748`; error border `--pt-danger` | `app/gymeg-design.css` |
| Sidebar | Width 276px desktop (220/212 at breakpoints), active item gradient `110deg → #8B30E8` with a 3px start edge | `app/globals.css`, `app/gymeg-design.css` |

## 9. Never

- A font size outside 14/16/20/28 and 32/42/46.
- `letter-spacing` on Arabic.
- A gradient on a card, a table, a badge or a page background. The only gradients are the
  primary button, the active nav item, the brand mark and the loading screen's radial
  wash — `app/gymeg-design.css`.
- Pure `#000` or `#fff`. Use `--ink` / `--paper`.
- A coloured glow, a neon shadow, or `backdrop-filter` anywhere except the modal backdrop.
- Physical `left`/`right` in a component that has to mirror for RTL.
- A raw database value, HTTP status or error code in user-visible text.
- A new colour outside the palette; club theming goes through the `--club-*` variables.

## 10. Where each value came from

| File | What it owns |
| --- | --- |
| `app/gymeg-design.css` | Brand palette, dark/light tokens, fonts (Cairo/Inter/Montserrat), button, field, modal, toast, badge, sidebar, club overrides, reduced motion, print |
| `app/globals.css` | `--ink`/`--paper`/`--line` roots, card and stat card, table rules, form and focus rules, typography block and display tokens, RTL letter-spacing reset, mobile rules, assistant clearance |
| `app/member/member-design.css` | Member app surface: `100dvh`, 48px top bar, club mark, mobile typography |
| `app/assistant-panel.tsx` | Keyboard handling through `visualViewport` and `--assistant-keyboard` |
| `public/fonts/cairo.css`, `/fonts/cairo-N-ar.woff2` | Cairo subsets per weight |
| `tests/type-scale.test.mjs` | Enforces the closed type scale |
| `package.json` | `lucide-react` as the icon set |
