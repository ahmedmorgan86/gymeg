---
name: GymEG
version: "2.0"
updated: "2026-12-23"
description: "GymEG's design language: one purple-led, RTL-first Arabic product UI covering the gym-management app, the club workspace and the public site. Two tiers share one palette and one type scale, the base product layer (--pt-*) and the Club Control Room layer (--gx-*)."
structure: "Section skeleton adapted from the DESIGN.md format popularised by VoltAgent/awesome-design-md (MIT). Structure only: no third-party colour, logo, name or typeface appears in this file."
source: "Values first read from the repository on 2026-12-18 (v1) and re-read on 2026-12-23 from app/buttons.css, app/gymeg-design.css, app/globals.css, app/control-room.tsx and tests/harness/design-spec.mjs. Every value names the file it came from."
colors:
  brand:
    primary: "#7C3AED"
    electric: "#A855F7"
    deep: "#5B21B6"
    hover: "#7045db"
    violet-soft: "#C4A6FF"
    purple-text-light: "#6D28D9"
    purple-text-dark: "#A78BFA"
  dark:
    background: "#12101C"
    panel: "#1B1729"
    panel-raised: "#241E35"
    text: "#F5F3FF"
    muted: "#B2A9C5"
    line: "color-mix(in srgb, var(--paper) 15.7%, transparent)"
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
    danger-hover: "#DC2626"
    warning: "#F97316"
    warning-text-light: "#C2410C"
  control-room:
    purple: "#7C3AED"
    purple-bright: "#A855F7"
    purple-deep: "#5B21B6"
    violet-soft: "#C4A6FF"
    cyan: "#22D3EE"
    cyan-text-light: "#0E7490"
    volt: "#C6F135"
    night: "#07090D"
    night-2: "#0D0918"
    surface: "#0E1219"
    panel: "#171126"
    ink: "#F5F3FF"
    sub: "#B2A9C5"
    line: "rgba(255,255,255,.09)"
typography:
  font-arabic:
    fontFamily: Cairo
    weights: [400, 500, 600, 700, 800]
    letterSpacing: normal
  font-latin-text:
    fontFamily: Inter
  font-latin-display:
    fontFamily: Montserrat
  control-room-ui:
    fontFamily: "Cairo, Inter, sans-serif"
  control-room-display:
    fontFamily: "Cairo, Montserrat, sans-serif"
  text-scale: ["13px", "14px", "15px", "16px", "18px", "20px", "21px", "24px", "28px"]
  text-scale-tokens: "var(--text-13) … var(--text-28)"
  display-scale: ["32px", "42px", "46px", "48px"]
  display-scale-tokens: "var(--display-32) … var(--display-48)"
  minimum: 13px
  heading-arabic:
    lineHeight: 1.6
    fontWeight: 800
  heading-english:
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontSize: 16px
    lineHeight: 1.75
  mobile-input: 16px
reading-scale:
  normal: 1
  large: 1.15
  extra: 1.3
  rule: "set by Settings → Readability → Text size (data-text-size) and by a club's own fontSize; every size must be a token so it multiplies in one place"
rounded:
  button: 12px
  card: 12px
  card-mobile: 14px
  panel: 16px
  control: 11px
  nav-item: 9px
  badge: 5px
  modal: 20px
  modal-mobile: 15px
  pill: 999px
  control-room-card: 20px
  control-room-control: 14px
spacing:
  base: 4px
  layout: [8, 16, 24, 32]
  control-room-scale: [8, 16, 24, 40, 64, 96]
  card-padding: 22px
  card-padding-mobile: 20px
  control-padding: "11px 13px"
  field-gap: 8px
  button-padding: "0 24px"
shadow:
  light: none
  dark: "0 12px 40px color-mix(in srgb, var(--ink) 14.1%, transparent)"
  button: "0 4px 11px #8258ef19"
  modal: "0 24px 100px color-mix(in srgb, var(--ink) 53.3%, transparent)"
  control-room-card: "0 24px 56px rgba(6,3,26,.55)"
  control-room-glow: "0 12px 36px rgba(124,58,237,.45)"
motion:
  common: 140ms
  field: 120ms
  control: 180ms
  confirm: 260ms
  press-scale: 0.96
  press-shift: 1px
  count-up: 640ms
  control-room-fast: 160ms
  control-room-mid: 320ms
  control-room-slow: 640ms
  control-room-ease: "cubic-bezier(.2,.7,.2,1)"
focus:
  ring-light: "#7C3AED"
  ring-dark: "#b49bf6"
  ring-contrast: "5.49:1 on the light page, above the 3:1 ring floor"
  outline: "3px solid, offset 3px"
  halo: "0 0 0 3px var(--purple-soft)"
touch:
  minimum: 44px
  button-height: 48px
  icon-hit-area: "inset -9px"
  assistant-clearance: "calc(112px + env(safe-area-inset-bottom,0px))"
---

# GymEG DESIGN.md

**ملخص بالعربي (لصاحب المشروع):** الملف ده مرجع التصميم بتاع GymEG، مكتوب بشكل أي وكيل برمجة يقدر يقراه ويبني عليه من غير ما يخمّن. النسخة 2 اتبنت على نفس هيكل ملفات DESIGN.md المشهورة (VoltAgent/awesome-design-md، MIT)، الهيكل بس: مفيش لون ولا لوجو ولا اسم ولا خط متاخد من حد، وكل اللي جوه بتاعنا ومكتوب جنبه الملف اللي اتاخد منه. مفيش لوجو جديد ولا هوية جديدة، ده توثيق للقواعد الموجودة.

اللي اتغير في النسخة دي، وكلّه متأكد من الكود:
- **مقاس النص الأدنى بقى 13px** بدل 14، والمقياس 9 مقاسات (13/14/15/16/18/20/21/24/28) مش 4.
- **الزرار الأساسي بقى لون واحد مسطح** `#7C3AED` وارتفاعه 48px (ملف `app/buttons.css`، 21 ديسمبر)، مش تدرّج زي ما كان مكتوب.
- **طبقة «غرفة التحكم»** (`--gx-*`، شغل 20–21 ديسمبر) كانت مش موثّقة خالص في الملف القديم، وبقت قسم كامل هنا: كروت 20px، سيان للحيّ بس، فولت للتسويق بس.
- كل قيمة قديمة اتأكدت أو اتصلحت، واللي مالوش وجود في الكود اتشال.

الحاجة اللي محتاجة قرارك لسه زي ما هي: المسافات في الكود فيها 18px و22px مش على مقياس 8، والملف بيقول للمقاس الجديد 8/16/24/32.

## 1. What this file takes from the structure, and what is ours

This file follows the **section skeleton** of the DESIGN.md format that VoltAgent's `awesome-design-md` collection popularised: a YAML front-matter token block, then Overview, Colour, Typography, Layout, Elevation & Depth, Shapes, Components, Do's and Don'ts, with token references such as `{colors.brand.primary}` inside the prose.

That collection is MIT licensed. The licence covers the text of those files. It does not grant any right to the identity of the brands they analyse, and none of it is used here. Nothing in this file is copied from a company's palette, logo, name, typeface, wording or layout.

| Section | Taken from the structure | Ours |
| --- | --- | --- |
| Front matter | The idea of one YAML block holding every token, so an agent reads values instead of hunting CSS | Every token: our purple, our two themes, our Cairo scale, our radii, our motion |
| Overview | One prose section that says what the system is and a "Key characteristics" list | Our two tiers, our product (multi-club gym management), our tone |
| Colour | Grouping into Brand & Accent / Surface / Text / Semantic, and a rule about how much accent a page may spend | `#7C3AED` as the only action colour, the cyan-rationed and volt-marketing-only rule, our contrast numbers |
| Typography | A hierarchy table plus "Principles" | Cairo first, Arabic leading, the 13px floor, the reading scale, Latin pair (Inter, Montserrat) |
| Layout | Spacing system, grid, whitespace philosophy, responsive strategy | 4px base with 8/16/24/32 steps, our 700px and 390/1280 breakpoints, the 112px assistant clearance |
| Elevation & Depth | The section itself, and separating real elevation from decorative depth | Light mode flat, dark mode one shadow, the control room's glow used in three places only |
| Shapes | A radius table tied to component jobs | Our two radius sets (base 12, control room 20) and the button's own 12 |
| Components | Per-component named entries (buttons, cards, inputs, navigation, signature components) | Our tokens and measured geometry, each with the file it lives in |
| Do's and Don'ts | Two lists, phrased as rules a reviewer can check | Our rules, including the ones Ahmed corrected by hand |
| (not taken) | Any example kit, `ex-*` surface, brand story, marketing voice, or reference imagery | This file has no illustrative example surfaces, because every value here is measured from our own code |

Rule of thumb: the structure is borrowed, the content is measured. If a value here is not in our repository, it does not belong in this file.

## 2. Overview

GymEG is a gym-management product with three surfaces that must feel like one product: the club workspace the owner and staff work in all day, the member app on a phone, and the public site that sells it. The design language is a calm, dense, purple-led operational UI in Arabic first, with English written as a real second language rather than a mirror.

Two tiers share the palette and the type scale:

- **Base product layer** (`--pt-*` in `app/gymeg-design.css`, with `app/globals.css` as the foundation). Cards at 12px, controls at 11px, one shadow in dark mode, gradients confined to brand and active surfaces.
- **Club Control Room layer** (`--gx-*`, added 2026-12-20, in `app/gymeg-design.css` and `app/control-room.tsx`). Cards at 20px, controls at 14px, a soft gradient wash on the shell and the Today header, cyan rationed to live information, volt reserved for marketing. It restyles shared primitives inside the internal shells and the public site, so club presets, light mode and custom club designs keep working.

**Key characteristics:**
- Purple `{colors.brand.primary}` is the only action colour. It is the fill of a primary button, the active nav item, and the focus ring. Nothing else gets to be purple-and-clickable.
- Arabic RTL is the default direction, not a translation pass: logical properties everywhere, no letter-spacing on Arabic at all, 1.6 leading on Arabic headings.
- Cairo carries the product. Inter and Montserrat exist for Latin text and the Latin wordmark only.
- The type scale is a closed set of nine text sizes with a 13px floor, all of them tokens so the reading setting multiplies one value in one place.
- Flat by default. Light mode has no shadow at all; dark mode has one. Elevation is used to separate a modal from the page, not to decorate.
- Dense tables and numbers: tabular figures, Latin digits in both languages, money never counts up.
- Every rule here exists because a screen failed without it. Section 11 lists those corrections by name.

## 3. Colour

### Brand and accent

| Token | Value | Job | Source |
| --- | --- | --- | --- |
| `{colors.brand.primary}` | `#7C3AED` | The one action colour: primary button fill, active nav, focus ring, brand mark | `app/gymeg-design.css`, `app/buttons.css` |
| `{colors.brand.electric}` | `#A855F7` | The second half of the brand: the highlighted half of the wordmark, gradient end | `app/gymeg-design.css` |
| `{colors.brand.deep}` | `#5B21B6` | Primary button pressed | `app/buttons.css` |
| `{colors.brand.hover}` | `#7045db` | Primary button hover | `app/buttons.css` |
| `{colors.brand.violet-soft}` | `#C4A6FF` | Control-room secondary purple, for lines and quiet emphasis | `app/gymeg-design.css` |
| `{colors.brand.purple-text-light}` | `#6D28D9` | Purple **text** on a light page | `app/gymeg-design.css` |
| `{colors.brand.purple-text-dark}` | `#A78BFA` | Purple **text** on a dark page | `app/gymeg-design.css` |

The two purple-text tokens are not decoration. `#7C3AED` on the control room's night `#0D0918` measures 3.45:1, which fails for text, so text uses `#A78BFA` on dark and `#6D28D9` on light. The fill colour and the text colour are two different tokens on purpose.

### Surface and lines

- Dark is the app default: background `#12101C`, panel `#1B1729`, raised `#241E35`, line `color-mix(in srgb, var(--paper) 15.7%, transparent)` (`app/gymeg-design.css`).
- Light is a first-class mode, not an inversion: background `#F5F3FF`, panel `#FCFCFE` (`--paper`), raised `#F0ECFA`, line `#7C3AED20` (`html[data-color-mode=light]` in `app/gymeg-design.css`).
- Foundations: `--ink: #242338`, `--paper: #FCFCFE`, `--on-accent: #FBFAFF` (`app/globals.css`).
- Control room: night `#07090D`, night-2 `#0D0918`, surface `#0E1219`, panel `#171126`, line `rgba(255,255,255,.09)` (`app/gymeg-design.css`).
- Per-club theming is a product feature: `--club-accent`, `--club-radius`, `--club-button-radius`, `--club-accent-text` override the defaults and must keep working on every new screen. A club's accent must survive hover and dialogs.

### Text

- Body text is `--text` (`#242338` light, `#F5F3FF` dark). Secondary text is `--muted` (`#675B77` light, `#B2A9C5` dark).
- Text on the accent is `--on-accent: #FBFAFF`, never pure white.
- Never pure `#000` or `#fff` anywhere.

### Semantic

Success `#22C55E`, danger `#EF4444`, warning `#F97316`. Badges and text use the darker variants in light mode (`#15803D`, `#B91C1C`, `#C2410C`) and the bright ones in dark. Destructive button hover is `#DC2626`. Semantic colour is never used decoratively; a red border means something failed.

### Accent budget (the control room rule)

- **Purple leads.** It is intent and action.
- **Cyan is rationed to live information**, and in the control room it appears only at the pulse tip and at the end of the ring gradient. Cyan text is `#0E7490` on light, `#22D3EE` on dark.
- **Volt `#C6F135` is marketing only.** It belongs on the public site, never in the product.
- White on cyan measures 1.81:1 and fails, so cyan is either text on the navy surfaces or a fill with dark text on it (`#062A33`).

### One action per screen

- **One screen carries one primary action.** Everything else is secondary or quiet: a second filled purple button on the same screen means neither of them is the action.
- **Order by size, then colour, then space.** The action is the largest and the only filled purple; position and whitespace do the rest. Do not reach for a new colour to make something more important.
- **One strong colour per screen.** Purple is that colour. Cyan, volt and the semantic three are guests, and each one spends the budget the accent rule above sets.
- **Status stays quiet: a dot and words, never a saturated fill.** A badge is the state colour at 8 to 9% alpha with dark text; a status line is a 6px dot beside a sentence. A whole card or row filled with `#22C55E`, `#EF4444` or `#F97316` is not a status, it is a warning light, and it competes with the action.

### Gradients

Gradients are confined to: the control-room shell sidebar, the Today header, the section-head rule, the active nav item, the member hero, the brand mark and the loading screen. Never on a card, a table, a badge, or a page background. The control-room gradient is `linear-gradient(120deg, #7C3AED, #A855F7 55%, #22D3EE)` and its soft variant `linear-gradient(135deg, #2B1B4F, #171126 60%, #0D0918)`.

## 4. Typography

### Families

| Family | Carries | Source |
| --- | --- | --- |
| **Cairo** | Arabic UI and headings, and the base UI font before any Latin override | `app/globals.css` (`@font-face` 400/500/600/700/800, `/fonts/cairo-N-ar.woff2`) |
| **Inter** | Latin body and UI text | `app/gymeg-design.css` (`/fonts/inter-latin-v2.woff2`, variable opsz 14-32 / wght 100-900, 138 codepoints, 49,132 B) |
| **Montserrat** | Latin display: `h1`, `h2` in LTR, the `.brand-word` | `app/gymeg-design.css` (`/fonts/montserrat-latin-v2.woff2`, variable wght 100-900, 132 codepoints, 25,968 B) |

- Base stack: `body { font-family: Cairo }`. Latin switches to `Inter, Cairo, sans-serif`, and Arabic switches back through `html[lang=ar] body`, `[lang=ar]`, `[dir=rtl]` to `Cairo, Inter, sans-serif` (`app/gymeg-design.css`).
- Latin display is selected by direction: `[dir=ltr] h1, [dir=ltr] h2, .brand-word { font-family: Montserrat, Cairo, sans-serif }`. Arabic headings stay Cairo.
- The control room names the same two stacks as tokens: `--gx-font-ui: Cairo, Inter, sans-serif`, `--gx-font-display: Cairo, Montserrat, sans-serif`.
- No fourth family. IBM Plex Sans Arabic is not in the repository, so tables keep Cairo with tabular figures until a subset is added deliberately.

### Scale

| Step | Token | Use |
| --- | --- | --- |
| 13px | `var(--text-13)` | The floor: field labels, badges, fine print, the wordmark's small line |
| 14px | `var(--text-14)` | Table headers, secondary UI, dense rows |
| 15px | `var(--text-15)` | Small body |
| 16px | `var(--text-16)` | Body, inputs (also the iOS no-zoom minimum) |
| 18px | `var(--text-18)` | Emphasised body, card titles |
| 20px | `var(--text-20)` | Section titles, KPI labels |
| 21px | `var(--text-21)` | The brand word, larger card titles |
| 24px | `var(--text-24)` | Page headings in the product |
| 28px | `var(--text-28)` | The largest product heading |

Display pair for the public site: `var(--display-32)`, `var(--display-42)`, `var(--display-46)`, `var(--display-48)`.

`tests/harness/design-spec.mjs` holds these sets as data, and `tests/type-scale.test.mjs` fails the build for any size outside them or below 13, in every stylesheet under `app/` and in inline styles in `.tsx`.

### Principles

- **13px is a floor, not a preference.** A field label at 11px on a 390px phone is not readable. The floor arrived on 2026-12-23 after 18 files carried hand-written sizes at 10, 10.5, 11, 11.5 and 12 next to 13.5, 14.5, 19 and 23.
- **Sizes are tokens, never literals.** A literal `13px` is on the scale and still ignores the reading setting, because only the token multiplies `--reading-scale`. `app/globals.css` declares `--text-13` through `--text-28` as `calc(Npx * var(--reading-scale,1))`.
- **Arabic headings breathe:** line-height 1.6, weight 800. At 32 to 48px the descenders and dots clip at 1.2, so the taller leading is deliberate.
- **Latin headings are tight:** line-height 1.2, weight 800, `letter-spacing: -.02em`.
- **No letter-spacing on Arabic at all.** Tracking breaks the joins between letters and reads as damaged text. `[dir="rtl"] * { letter-spacing: normal !important }` (`app/globals.css`). Tracking is a Latin-only tool.
- **Inputs are 16px at 700px and below**, so iOS does not zoom the page on focus.
- **Body copy** is 16px at line-height 1.75. Weight differs by layer: 600 in `app/globals.css`, 500 once `app/gymeg-design.css` is loaded.

### The reading scale

`Settings → Readability → Text size` writes `data-text-size`, which sets `--reading-scale` to `1.15` (large) or `1.3` (extra); a club's own `fontSize` sets it as `fontSize / 16`. Every text size must be a token so the setting multiplies in one place. Containers that carry text scale with it too: the sidebar is `calc(276px * var(--reading-scale,1))`, and its copyright line wraps instead of pushing the box wider.

## 5. Layout

### Spacing system

- Base unit 4px. Layout steps 8 / 16 / 24 / 32. Compact rows inside cards: 10 / 12 / 14.
- Control room scale: 8 / 16 / 24 / 40 / 64 / 96 (`--gx-space-1` … `--gx-space-6`).
- Measured today: card padding 22px (20px on mobile), stat card 18px 20px, control padding `11px 13px`, button padding `0 24px`, field gap 8px (`app/globals.css`, `app/gymeg-design.css`, `app/buttons.css`).
- Known drift: the code still carries 18px and 22px gaps that are not on the 8 grid. New work uses 8/16/24/32 and does not add more odd values.
- Owner's rules that outrank any single number: the same padding in every card on a screen, the same gap between a number and its label everywhere, card and table edges on one line, larger gaps between sections than inside them.

### Grid and container

- The product runs a shell: sidebar `276px` on desktop (220 and 212 at the narrower breakpoints, 78px as a rail because the rail carries no text), a sticky top bar, and a content column that never scrolls sideways. `overflow-x: hidden` on the shell used to make the whole page scroll vertically and the admin header stopped sticking; that is why the shell clips horizontally instead.
- Public pages sit in a centred container with the header band inside it. The header is one shared component so two public pages cannot drift apart.
- Tables are the densest surface: no cell grid, one 1px line between rows, header at 14px weight 700 uppercase muted, tabular figures, and Arabic headers that wrap rather than ellipsize.
- The members table's header row sticks inside its own box, not to the viewport. `#console-members-table .table-scroll` is the scrollport (`overflow:auto`, `max-height: calc(100vh - 220px)`) and the rule is `thead th{position:sticky;top:0;z-index:7}`, so the `thead` element itself stays `static` by design: measuring it says "not sticky" while the header is doing exactly what it should. Measured 2026-12-24 on `2b70f4c` at 1112: scrolling the box 420px holds the header at the box top while the rows move under it. A viewport-level header would need every ancestor to be `overflow:visible`, and `overflow-x:auto` forces `overflow-y:auto` on the same element, so that route trades the horizontal scroll that keeps the wide table readable for a header that follows the page. Keep the box (Ahmed, 2026-12-24).

### Whitespace philosophy

The product is dense on purpose. Staff read it all day and scan it for one number, so rows are tight, borders are hairlines, and separation comes from a line and a weight change rather than from air. The air is spent where the eye needs a rest: above a section head, around a KPI, and at the bottom of every page.

### Responsive strategy

| Width | What changes |
| --- | --- |
| 1280px and up | Full shell: sidebar 276px, multi-column stat grids, tables at full width |
| 1024px | Sidebar steps down, grids drop a column |
| 700px and below | Two-column form rows collapse to one, inputs go to 16px, cards go to 14px radius and 20px padding |
| 390px | The narrowest supported phone: the header holds one line, nav labels wrap, nothing is clipped |

- Nothing may scroll horizontally. A control that does not fit gets a smaller label or wraps; it does not overflow.
- Full-height surfaces use `100dvh`, never `100vh`. Modals cap at `max-height: calc(100dvh - 28px)`.
- Where iOS draws the keyboard over the layout viewport, measure the covered height from `visualViewport` and lift the surface by it, as the assistant sheet does with `--assistant-keyboard`.
- Page content ends with `padding-bottom: calc(112px + env(safe-area-inset-bottom,0px))` so the fixed assistant launcher never covers the last row's action. That number came from a real defect on 2026-12-17 at 1280x900.

## 6. Elevation and depth

- **Light mode is flat.** `--shadow: none`. Separation comes from a 1px `--line` border and the surface tone.
- **Dark mode has one shadow:** `0 12px 40px color-mix(in srgb, var(--ink) 14.1%, transparent)`.
- **Modals** are the only truly elevated surface: `0 24px 100px color-mix(in srgb, var(--ink) 53.3%, transparent)` over a backdrop of `#090711b8` with `blur(5px)`.
- **Control room** adds two: `--gx-shadow-card: 0 24px 56px rgba(6,3,26,.55)` on cards and panels, and `--gx-shadow-glow: 0 12px 36px rgba(124,58,237,.45)` on exactly three surfaces, the active sidebar item, the active tab, and the modal.
- Glow is not decoration. It marks the one thing that is currently selected or open. It never appears on the public site, on a card, or on hover.
- `backdrop-filter` appears only on the modal backdrop.

## 7. Shapes

| Token | Value | Job | Source |
| --- | --- | --- | --- |
| `{rounded.button}` | 12px | The canonical primary, secondary and destructive button | `app/buttons.css` |
| `{rounded.card}` | 12px (14px mobile) | Cards and stat cards in the base layer | `app/globals.css` |
| `{rounded.panel}` | 16px | Panels (`--pt-radius`) | `app/gymeg-design.css` |
| `{rounded.control}` | 11px | Fields and secondary controls (`--pt-control-radius`) | `app/gymeg-design.css` |
| `{rounded.nav-item}` | 9px | Sidebar nav items | `app/gymeg-design.css` |
| `{rounded.badge}` | 5px | Badges and state chips | `app/globals.css` |
| `{rounded.modal}` | 20px (15px mobile) | Dialogs | `app/gymeg-design.css` |
| `{rounded.pill}` | 999px | Pills, avatars, the assistant launcher | both |
| `{rounded.control-room-card}` | 20px | Cards and panels inside the app shell and Today | `app/gymeg-design.css` |
| `{rounded.control-room-control}` | 14px | Buttons, rows and controls inside the app shell | `app/gymeg-design.css` |

- A circle is a shape, not a corner: `50%` is allowed and is not on the scale.
- `tests/harness/design-spec.mjs` enforces `5/9/11/12/14/15/16/20/999` plus `50%` and `0` on live pages. `app/globals.css` still carries older radii from earlier batches (10, 13, 18, 21, 22, 24, 25, 30, 99); new work uses the scale, and an old one is fixed when its screen is touched.
- One radius per element. A card with a 12px card radius does not get a 11px inner control radius to look "softer"; the control uses its own token.

## 8. Components

### Buttons

`app/buttons.css` is the token set and the reference implementation. Every page reads `--btn-*` from its own class, so the look and the geometry cannot drift page to page.

| Part | Rule |
| --- | --- |
| Geometry | `--btn-h: 48px`, `--btn-pad: 0 24px`, `--btn-r: 12px`, `min-height` never below the 44px touch floor |
| Primary | Fill `#7C3AED`, text `#FBFAFF`, shadow `0 4px 11px #8258ef19`. Hover `#7045db`, pressed `#5B21B6` |
| Secondary | Transparent fill, 1px line at `color-mix(in srgb, var(--text) 52%, transparent)`, text colour; hover takes the border and the text to `#7C3AED` |
| Destructive | Fill `#EF4444`, hover `#DC2626`, text `--on-accent` |
| Press | `scale(0.96)` on a 140ms ease-out. Carries `!important` on purpose, because a global `button:active` rule would otherwise win every press |
| Disabled | No shadow, transparent border, fill `color-mix(in srgb, var(--btn-bg) 18%, var(--surface))`, text `color-mix(in srgb, var(--text) 62%, var(--btn-bg))` |
| Loading | The label stays, a 16px spinner joins it, the width does not jump, `aria-busy="true"` |
| Focus | Drawn once, in `app/globals.css`, using `--btn-focus` |

The rule behind it, in Ahmed's words on 21 December: every primary button on the site is the obvious main action, one consistent style, not a different look per page. Before this file the site had nine primary-button looks, four focus-ring colours, and five primaries with no hover state at all, measured live.

The button is a flat fill, not a gradient. One legacy exception survives in the code: the member-access panel's primary button still paints `linear-gradient(105deg, #7c3aed, #9333ea)` in `app/globals.css`. It is drift, it is not the pattern, and it goes when that screen is next touched.

### Fields and forms

- Fill `--surface-soft`, 1px `--line`, radius 11px (14px in the control room), padding `11px 13px`, `min-height: 44px`, 16px text on mobile.
- Focus is always visible: 3px outline offset 3px, or the ring plus `0 0 0 3px var(--purple-soft)` halo on fields. The ring is never removed without a replacement.
- Validation messages are Arabic sentences that say what is wrong and what to do, inline, under the field. No browser-native bubble over a date row.
- Errors never expose an internal identifier. Codes stay in the logs.

### Cards and containers

- Card: `--surface`, 1px `--line`, radius 12px (14px mobile), padding 22px (20px mobile). Control room: radius 20px, `--gx-shadow-card`, padding on the control-room scale.
- Stat card: 18px 20px padding, the number at 24 to 28px weight 800 with `font-variant-numeric: tabular-nums`, and `direction: ltr; text-align: start` so the figure is never reordered by RTL.
- The same padding in every card on a screen. A card that needs more air gets a bigger gap between its sections, not a different padding.

### Tables

No cell grid. One 1px line between rows. Header 14px weight 700, uppercase, muted. Figures tabular. Arabic header cells wrap (`white-space: normal`, `overflow-wrap: break-word`) instead of truncating; a name that must truncate gets one ellipsis, never a half-joined letter. No `line-clamp` on Arabic labels.

### Badges, modals, toasts

| Element | Rule |
| --- | --- |
| Badge | Radius 5px, padding 4px 8px, 13px weight 600, state colour at 8 to 9% alpha fill |
| Modal | `--surface`, radius 20px (15px mobile), 1px `#a855f730`, backdrop `#090711b8` with `blur(5px)`, max-height `calc(100dvh - 28px)` |
| Toast | `--pt-panel-raised`, 1px `#a855f748`, error border `--pt-danger`, lifts above an open assistant sheet |

### Navigation

- Sidebar: 276px desktop, active item on a purple gradient (`110deg` to `#8B30E8`) with a 3px start edge. In the control room the active item also carries `--gx-shadow-glow`.
- Top bar: sticky, one line, logo and club name as one piece, day/night toggle as a sun/moon icon, account menu on the avatar, no other logout anywhere.
- Public header: every public page uses one shared header. Same height, same container, same logo size, same buttons, same items, with the current page marked by `aria-current`. A public page with its own header is a defect, not a style choice, and this is a standing instruction from Ahmed (2026-12-23) after the pricing page was found with a shorter, full-bleed header than the home and features pages.

### Signature components (control room)

These are the pieces that make the internal shell recognisable, all in `app/control-room.tsx`:

- **Eyebrow:** a small `--gx-font-display` label above a section head, with the section-head rule drawn by a gradient `:after`.
- **Today header:** the `--gx-grad` wash with a one-line summary and the pulse line beneath it.
- **Pulse line:** a drawn SVG track with a single cyan tip, marking that the numbers are live.
- **KPI card:** big tabular number, small label, one accent per metric, an alert variant that switches the number to the danger tone.
- **Goal ring:** an 84-unit SVG, radius 34, stroke drawn to the fraction, gradient ending in cyan, the percentage in the centre, and the label and detail beneath.
- **Count-up:** numbers animate from their previous value over 640ms with an ease-out; money never counts up, it is printed.
- Every one of them collapses under `prefers-reduced-motion`: the CSS zeroes `--gx-dur-*` and the component checks `matchMedia` before animating.

## 9. Motion

| Case | Duration | Source |
| --- | --- | --- |
| Field borders and small state changes | 120ms | `app/gymeg-design.css` |
| The common case: buttons, hover, press | 140ms ease-out | `app/buttons.css` |
| A control settling (background, border, shadow) | 180ms | `app/globals.css` |
| A success confirmation | 260ms | `app/globals.css` |
| Control-room fast / mid / slow | 160ms / 320ms / 640ms, `cubic-bezier(.2,.7,.2,1)` | `app/gymeg-design.css` |
| Count-up, ring draw, pulse draw | 640ms | `app/control-room.tsx` |

- Press feedback is `scale(0.96)` on buttons and a 1px downward shift elsewhere. A primary button does not lift or change size on hover.
- Motion is a light touch in the app and the admin panel, richer only on the public site, where scroll reveals, counters and marquees are expected. Reduced motion is honoured everywhere, without exception.
- `@media (prefers-reduced-motion: reduce)` removes animation and transition, and zeroes the control-room duration tokens rather than each rule.

## 10. Direction, numerals and language

Arabic RTL is the first case, not an afterthought.

- Layout is built on logical properties: `inset-inline-start`, `border-inline-end`, `margin-inline-start`. A physical `left` or `right` in a component that has to mirror is a bug.
- **Digits are Latin in both languages.** Money and dates format through `Intl.NumberFormat('ar-EG-u-nu-latn')` and `Intl.DateTimeFormat('ar-EG-u-nu-latn')`. Owner's rule: «الارقام كلها انجليزي» (2026-12-11).
- Money and stat figures use `font-variant-numeric: tabular-nums`, and are printed, not counted up.
- Dates show `dd/mm/yyyy` and times in 12-hour form in both languages. Money fields show `0.00` with the currency inside the field.
- Every screen exists in Arabic and English, both written rather than machine-translated at render time. Arabic has no uppercase, so a tracked uppercase header stays as written.
- Arabic inline validation, never an English browser bubble.
- Arabic never takes letter-spacing, never gets `line-clamp`, and never truncates mid-join.

## 11. Screen rules (each one came from a real correction)

- **Touch target 44px minimum.** Buttons, inputs, selects, textareas and nav items carry `min-height: 44px` (31 declarations in `app/globals.css`); an icon-only control grows its hit area with `::after { inset: -9px }` instead of growing the visible button.
- **The keyboard must not squeeze the form.** `dvh` for full-height surfaces, capped modals, `visualViewport` measurement where iOS overlays the layout, and two-column rows that collapse at 700px.
- **Arabic text is never clipped.** Nav titles and section labels wrap rather than ellipsize.
- **The wordmark's tagline is two lines by counter, not by wrapping.** `GYM MANAGEMENT` / `SYSTEM`, 13px with .3px tracking (13 is the scale floor), in the 220px sidebar. One line is 201px at 14px, so it would need a 293px sidebar; the wider sidebar costs more than the tagline is worth. The break is a `<br/>` in `app/workspace.tsx`; the tagline is not held on one line, so at the large reading setting it wraps again instead of clipping. The brand's end padding drops to 16px to pay for it (56px below 1000px, where the drawer's close button appears).
- **Errors are Arabic sentences, not codes.**
- **Focus is always visible**, on every field and every button, in both themes.
- **Nothing hides under the assistant.** The 112px clearance and the lifted toast.
- **Print is a real output.** `@media print` forces the paper background, `#12101C` text and `#7C3AED` primary.
- **Icons:** one stroke weight per set (the sidebar uses 1.65), Lucide only (`lucide-react` in `package.json`), never an emoji as a UI icon.
- **Sign-in pages fit the screen** with no scroll, and the account menu does not appear on them.
- **Two test files are slow, not broken.** `tests/hot-slice.test.mjs` (4 tests, 97s alone) and `tests/hot-ops-differential.test.mjs` (3 tests, 23s alone) pass when run on their own with `GYMOS_DATA_BACKEND=postgres`; inside a batch they can push the whole run past the shell's 120-second limit and look like hangs. Run them separately, or with a longer timeout, before calling a red batch real.
- **The suite has one variable that must be set, and its name is easy to misspell.** On 24 December 2026 five cron-authorization tests were reported as failing for a day: they were run as `node --test` without `GYMOS_DATA_BACKEND=postgres`, and `app/lib/firestore-db.ts` refuses to guess a backend, so every call threw before reaching the assertion. It is `GYMOS_DATA_BACKEND` (GYMOS, not GYMODS). Run the suite as `npm test` does; a failure whose message is "GYMOS_DATA_BACKEND must be ..." is the invocation, not the code.
- **A label in the source is not evidence the control is on the screen.** On 24 December 2026 the assistant guide quoted «دعوة موظف جديد» and a test went green because that string exists in `app/team-page.tsx` — while the button a person actually presses on that screen is «إنشاء كود صالح 24 ساعة ولمرة واحدة». The rendered screen is the source; a string match only proves the string exists somewhere in the file.

## 12. Do's and Don'ts

### Do

- Use `#7C3AED` for the one action on the screen and let everything else stay quiet.
- Use the token (`var(--text-16)`, `var(--btn-h)`, `var(--gx-radius-card)`), never the number.
- Write Arabic first and check it in RTL before you look at the English.
- Keep cards flat: surface, hairline, one radius, the same padding as their neighbours.
- Spend cyan on live information only, and keep volt out of the product.
- Wrap Arabic labels, and let a long name take one ellipsis if it truly must truncate.
- Check the phone at 390px with the text size on "extra" before calling a screen done.
- Reach for `--gx-*` inside the app shell and `--pt-*` outside it, and never mix the two radius sets in one card.

### Don't

- Don't introduce a colour outside the palette. Club theming goes through `--club-*`.
- Don't put a gradient on a card, a table, a badge, or a page background.
- Don't use a font size outside the nine steps and the display pair, and never below 13px.
- Don't add `letter-spacing` to Arabic, in any form.
- Don't use pure `#000` or `#fff`.
- Don't add a glow, a neon shadow, or `backdrop-filter` outside the three surfaces and the modal backdrop listed above.
- Don't write a physical `left` or `right` in a component that has to mirror.
- Don't show a raw database value, an HTTP status or an error code to a user.
- Don't give a public page its own header.
- Don't change a value here without changing `tests/harness/design-spec.mjs` in the same commit.

## 13. Where each value came from

| File | What it owns |
| --- | --- |
| `app/globals.css` | `--ink`/`--paper`/`--line` roots, the `--text-13` to `--text-28` tokens and `--reading-scale`, card and stat card, table rules, form and focus rules, display tokens, the RTL letter-spacing reset, mobile rules, the 112px assistant clearance, print |
| `app/gymeg-design.css` | Brand palette, dark and light tokens, Cairo/Inter/Montserrat faces, button, field, modal, toast, badge, sidebar, club overrides, the `--gx-*` control-room tokens, the control-room shell and Today, reduced motion |
| `app/buttons.css` | `--btn-*` tokens and `.btn-primary` / `.btn-secondary` / `.btn-destructive`, press, disabled, loading, the dark-theme focus ring |
| `app/control-room.tsx` | The control-room primitives: count-up, goal ring, pulse line, and the rule that no data logic lives in them |
| `app/member/member-design.css` | Member app surface: `100dvh`, 48px top bar, club mark, mobile typography |
| `app/assistant-panel.tsx` | Keyboard handling through `visualViewport` and `--assistant-keyboard` |
| `app/public-site.module.css` | The public site: control-room tokens in marketing use, the marquee, the header band |
| `public/fonts/cairo-var-ar-latin-v2.woff2` | The one Cairo face: 400-800 variable, 225 codepoints (Arabic block, Latin and every character the site renders), 36,916 B, `unicode-range` declared in `app/globals.css` |
| `tests/harness/design-spec.mjs` | The scale, radii, control height and font families as data |
| `tests/type-scale.test.mjs` | Fails the build for any size outside the scale or below 13, in CSS and in inline styles |
| `tests/harness/design-gate.mjs` | Measures a live page against the spec and fails on anything outside it |
| `tests/chatgpt-review-fixes.test.mjs`, `tests/redesign-home.test.mjs` | The contrast-safe purple text tokens, tabular money, the purple-led tokens, reduced motion |
| `package.json` | `lucide-react` as the icon set |

## 14. How to change this file

1. Update `DESIGN.md` first, here, with the value and the file it comes from.
2. Update `tests/harness/design-spec.mjs` in the same change, because it is this document written as data.
3. Then update whatever measures or tests it. The gate and the tests must read the same numbers as this file, or the gate reports the specification itself as a defect.

If this file and the code disagree, the code wins for an existing screen and this file is the bug to fix. Do not invent a value that is not in the front matter.
