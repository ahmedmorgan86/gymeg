import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');

const topbarRule = () => {
  const rule = css.match(/\.member-mobile-app \.member-topbar\{([^}]*)\}/g) ?? [];
  const pinned = rule.filter((block) => /position:fixed/.test(block));
  assert.equal(pinned.length, 1, 'exactly one rule may pin the member header');
  return pinned[0];
};

test('the member header is pinned to the very top edge, not scrolling in the page flow', () => {
  const rule = topbarRule();
  assert.match(rule, /position:fixed/, 'a header in the page flow ends up mid-screen once the page scrolls');
  assert.match(rule, /inset-block-start:0/, 'it must sit flush with the top edge of the screen');
  assert.match(rule, /inset-inline:0/, 'it must be full-bleed to both sides, with no strip of page colour');
  assert.match(rule, /width:100%/, 'it must span the whole width');
  // It must be opaque so content passes underneath it, and it carries its own surface so
  // the bar reads as a header in both appearances instead of vanishing into the page.
  assert.match(rule, /background:var\(--surface\)/, 'the header carries the surface, not the page background');
  assert.doesNotMatch(rule, /background:transparent/, 'content must not show through the header');
  assert.match(rule, /z-index:\d+/, 'it must paint above the page content it covers');
});

test('no other rule leaves the header sticky or relative in the page flow', () => {
  const blocks = css.match(/\.member-mobile-app \.member-topbar\{[^}]*\}/g) ?? [];
  for (const block of blocks) {
    assert.ok(!/position:sticky/.test(block), 'a sticky header still leaves gaps at the edges and the top');
  }
});

test('page content starts below the pinned header and then scrolls underneath it', () => {
  const rule = css.match(/\.member-mobile-app \.member-app-scroll\{[^}]*padding-top[^}]*\}/g) ?? [];
  assert.equal(rule.length, 1, 'the scroll area needs one top padding sized to the header');
  // The header grows by the top system inset, so the clearance is the measured header plus that inset.
  assert.match(rule[0], /padding-top:calc\(var\(--member-header-h,48px\) \+ var\(--gymeg-safe-top\)\)/, 'clearance must come from the measured header plus the top system inset');
  assert.match(app, /setProperty\('--member-header-h'/, 'the app must publish the header height it actually rendered');
  assert.match(app, /ResizeObserver/, 'a row that grows when a label gets longer has to re-measure itself');
});

// The four combinations the harness caught: the header must be one row at 390 in
// Arabic and English, light and dark. The English light row is the widest, because
// the theme button reads «Night» where Arabic reads «ليلي» and the language button
// reads «العربية». A wrap anywhere in that row is what grew it to 111px and covered
// the first card.
test('no rule anywhere lets the header or its controls wrap to a second row', () => {
  const controlRules = css.match(/\.member-display-controls\{[^}]*\}/g) ?? [];
  assert.ok(controlRules.length > 0, 'the controls row must be styled');
  const wrap = controlRules.filter((block) => /flex-wrap:wrap/.test(block));
  assert.deepEqual(wrap, [], 'a later wrap rule is what made the English light row two rows tall');
  for (const block of controlRules) assert.match(block, /flex-wrap:nowrap/, 'every controls rule keeps the row on one line');
  const topbar = css.match(/\.member-mobile-app \.member-topbar\{[^}]*\}/g) ?? [];
  for (const block of topbar) assert.ok(!/flex-wrap:wrap/.test(block), 'the header row itself never wraps');
});

test('the club name and its eyebrow truncate instead of pushing the row wider', () => {
  assert.match(css, /\.member-mobile-app \.member-topbar \.member-brand\{min-width:0\}/, 'the brand must be allowed to shrink');
  assert.match(css, /\.member-mobile-app \.member-topbar \.member-brand small\{[^}]*text-overflow:ellipsis/, 'the eyebrow text is what gives way first');
});

test('the sign-in form never appears from a timer, only when the request answers', () => {
  assert.ok(!/revealLogin/.test(app), 'a fixed 4s reveal painted the PIN screen over a signed-in member whose answer was slow');
  assert.ok(!/loginFallback/.test(app), 'there is no login fallback timer left');
  assert.match(app, /setLoading\(false\)/, 'the request itself still ends the skeleton');
});

test('the header sits outside the scrolling area, so nothing can scroll above it', () => {
  const header = app.indexOf('<header className="member-topbar"');
  const scroll = app.indexOf('className="member-app-scroll"');
  assert.ok(header >= 0 && scroll >= 0, 'both the header and the scroll area must exist');
  assert.ok(header < scroll, 'the header must come before the scroll area, not inside it');
});

test('small phones give the club name the room: the switch word and the eyebrow step aside', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  assert.match(css, /@media\(max-width:480px\)\{\.member-theme-switch-text\{display:none\}/, 'the switch word must go below 480px');
  assert.match(css, /@media\(max-width:420px\)\{\.member-brand small\{display:none\}/, 'the eyebrow must go below 420px');
  const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');
  assert.match(app, /role="switch" aria-checked=\{memberTheme==='dark'\}/, 'the member switch names the mode it will switch to');
  assert.match(app, /<h1 dir="auto" title=\{data\?\.gym\.name\?\?'GymEG'\}>/, 'the club name carries its full text in a title when it truncates');
});

test('in English the language control is the globe alone below 420px, so the name has room', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\[dir="ltr"\] \.member-lang-text\{display:none\}/, 'the destination language stays written in both directions');
  const app = readFileSync(new URL('../app/member/member-app.tsx', import.meta.url), 'utf8');
  assert.match(app, /aria-label=\{t\('تغيير اللغة','Switch to Arabic'\)\} title=\{t\('تغيير اللغة','Switch to Arabic'\)\} className="button secondary member-lang"/, 'the globe keeps a name and a tooltip when its label is hidden');
  assert.match(app, /<span className="member-lang-text">/, 'the label is its own element so it can be hidden without losing the icon');
});

// A Latin club name inside the Arabic header must keep its own direction, so the
// ellipsis lands at the end of the name instead of eating its first words.
test('the club name in the member header takes the direction of its own text', () => {
  const tag = app.match(/<h1[^>]*>\{data\?\.gym\.name\?\?'GymEG'\}<\/h1>/)?.[0] ?? '';
  assert.ok(tag, 'the header club name is a single h1');
  assert.match(tag, /dir="auto"/, 'without dir=auto a Latin name is laid out RTL and loses its head, not its tail');
});

// The club name is the logo's neighbour, not a label that happens to be nearby.
test('the mark and the club name are one lockup with a fixed gap', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  assert.match(css, /\.member-brand\{gap:8px;flex:0 1 auto;justify-content:flex-start\}/, 'the brand must not stretch, so no slack opens between the mark and the name');
  assert.match(app, /<div className="member-brand"><span className="member-mark"/, 'the mark comes first in the lockup');
  assert.match(app, /<\/span><h1 dir="auto" title=/, 'the name follows the mark directly, with no eyebrow between them');
  assert.doesNotMatch(app, /<small>\{t\('مساحة العضو','MEMBER EXPERIENCE'\)\}<\/small>/, 'an eyebrow above the name pushes it away from the logo and reads as a separate element');
});

// The club decides the member app's appearance, so members get no mode switch of their own:
// a control that cannot change the club's look is worse than no control.
test('the member app has a switch that overrides the club for that member only', () => {
  assert.match(app, /role="switch" aria-checked=\{memberTheme==='dark'\}/, 'the header carries the member switch');
  assert.match(app, /clubDesignStyle\(clubDesign\)/, 'a club with a saved design gives members that design');
  assert.match(app, /presetThemeStyle\(clubTheme\)/, 'a club with only a preset gives members that preset');
  assert.match(app, /usePreference<'club'\|'light'\|'dark'>\('gymos\.member-theme','club'\)/, 'the club is the default and the member choice is stored locally');
});

// The header is the height of the controls, not a band with air in it.
test('the member header is 48px of content plus the safe area', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  assert.match(css, /\.member-mobile-app \.member-topbar\{[^}]*min-height:calc\(48px \+ var\(--gymeg-safe-top\)\)/, 'the pinned header must be 48px plus the notch the app reports, not 56px');
  assert.doesNotMatch(css, /min-height:calc\(56px \+ env\(safe-area-inset-top\)\)/, 'the old 56px band is gone');
  assert.match(css, /\.member-mobile-app \.member-app-scroll\{padding-top:calc\(var\(--member-header-h,48px\) \+ var\(--gymeg-safe-top\)\)\}/, 'the scroll clearance equals the measured header plus the top inset');
});

test('the topbar language button adds no block margin to the header height', () => {
  assert.match(css, /\.member-mobile-app \.member-topbar \.member-lang\{margin-block:0\}/, 'the shared button margin is cancelled inside the topbar');
});

// A member whose account carries a profile photo is what broke the 48px bar: the
// photo sat in a 44px avatar, the bar only had a min-height, and the row grew to
// 62-67px on his phone. The height is the bar's own number now, and every child is
// capped so no account can grow it.
test('the member header has a fixed height that no child can grow', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  const rule = topbarRule();
  assert.match(rule, /height:calc\(48px \+ env\(safe-area-inset-top\)\)/, 'the bar sets its own height, not only a minimum');
  assert.match(rule, /max-height:calc\(48px \+ env\(safe-area-inset-top\)\)/, 'a maximum keeps an oversized child from stretching it');
  // The bar keeps its own height and maximum, so no child can stretch it. It must
  // not clip what hangs out of it: the account menu opens below the bar and was
  // invisible because the bar hid it.
  assert.match(rule, /overflow:visible/, 'the bar must not clip the menu that opens under it');
  assert.match(rule, /align-items:center/, 'the row is centred inside the fixed height');
});

test('no control inside the member header is taller than the bar that holds it', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  // The bar's own height is the number every child has to fit inside.
  const bar = css.match(/\.member-mobile-app \.member-topbar\{[^}]*height:calc\((\d+)px/)?.[1];
  assert.ok(bar, 'the member header declares its height');
  const cap = Number(bar);
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, selector]) => selector.includes('.member-topbar'));
  const tooTall = [];
  for (const [, selector, body] of rules) {
    for (const m of body.matchAll(/(?:^|;)\s*(?:min-|max-)?height\s*:\s*(\d+)px/g)) {
      if (Number(m[1]) > cap) tooTall.push(`${selector.trim().slice(0, 70)} -> ${m[1]}px`);
    }
  }
  assert.deepEqual(tooTall, [], `every control fits inside the ${cap}px bar`);
  // And a child cannot stretch the bar past its own cap.
  assert.match(css, /\.member-mobile-app \.member-topbar\{[^}]*max-height:calc\(48px \+ env\(safe-area-inset-top\)\)/, 'the bar has a maximum, so an oversized child cannot grow it');
  assert.match(css, /\.member-mobile-app \.member-topbar>\*\{max-height:100%;min-height:0\}/, 'every direct child is bounded by the bar');
});

// A tap target is 44px, and this header is used one-handed while the member is holding a bag.
// The bar stays his 48px, so a 44px control leaves 2px above and below: that is the fit, not a
// bar that grows. The club mark is a logo, not a control, so it stays small.
test('every control in the member header is at least a 44px target', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  const blocks = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({selector, body}));
  const controls = blocks.filter(({selector}) => /\.member-topbar/.test(selector) && /(user-avatar|member-theme-switch|\.button)\b/.test(selector));
  const heights = controls.flatMap(({body}) => [...body.matchAll(/(?:^|;)(?:min-|max-)?height:(\d+)px/g)].map((m) => Number(m[1])));
  assert.ok(heights.length > 0, 'the header controls declare their height');
  assert.deepEqual(heights.filter((h) => h < 44), [], 'no header control may be smaller than a 44px target');
});

test('the avatar and the club mark are capped, and the photo is cropped rather than stretched', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  // Whatever size the design picks, the avatar and the mark carry a maximum so a profile photo
  // cannot decide the bar's height.
  const capped = (cls) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, selector]) => selector.includes(cls))
    .map(([, , body]) => body)
    .some((body) => /max-width:\d+px/.test(body) && /max-height:\d+px/.test(body));
  assert.ok(capped('.user-avatar'), 'the avatar carries a maximum width and height');
  assert.ok(capped('.member-mark'), 'the club mark carries the same cap');
  assert.match(css, /user-avatar-photo\{[^}]*object-fit:cover/, 'the photo is cropped to the circle instead of stretching the button');
});

// The last way a fixed bar can still grow is text: an Android WebView with a large
// system font scale inflates the club name's line box. The row is pinned and text
// sizing inside it does not scale, so the name truncates instead of growing the bar.
test('text scaling inside the member header cannot grow the bar', () => {
  const css = readFileSync(new URL('../app/member/member-design.css', import.meta.url), 'utf8');
  assert.match(css, /\.member-mobile-app \.member-topbar\{-webkit-text-size-adjust:100%;text-size-adjust:100%\}/, 'the bar opts out of text autosizing');
  assert.match(css, /\.member-mobile-app \.member-topbar h1\{line-height:32px;max-height:32px\}/, 'the club name keeps one 32px line box inside the bar');
});

// The staff shells (manager and support) use the shared .topbar. Below 480 it used
// to become two rows: the tools took a full-width second row and the language
// control dropped under the toggle and avatar. It is one row now, one centre.
test('the staff topbar keeps one row and one centre on a phone', () => {
  const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));
  const block = css.match(/@media\(max-width:480px\)\{\.topbar\{([^}]*)\}/)?.[1] ?? '';
  // The bar is 48px on a phone, the same height the member shell uses, so the two shells do
  // not shift when a person moves between them. The point of the assertion is the fixed
  // height, not the number: 56 was the old band.
  assert.match(block, /height:48px;min-height:48px;max-height:48px/, 'the staff bar has a fixed height, not a minimum');
  assert.match(block, /flex-wrap:nowrap/, 'the tools must not wrap to a second row');
  assert.match(block, /align-items:center/, 'every item shares one vertical centre');
  assert.ok(!/\.topbar\{[^}]*flex-wrap:wrap/.test(css), 'no rule may wrap the staff bar again');
  assert.match(css, /\.topbar-tools\{width:auto;flex:0 0 auto;flex-wrap:nowrap/, 'the tools stay on the same row as the breadcrumb');
});

test('the account menu sits above the notification panel instead of under it', () => {
  const css = ((readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8') + readFileSync(new URL('../app/app-globals.css', import.meta.url), 'utf8')).replace(/@media \(/g,'@media('));
  const menu = css.match(/\.account-menu\{[^}]*z-index:(\d+)/)?.[1];
  const panel = css.match(/\.notification-panel\{[^}]*z-index:(\d+)/)?.[1];
  assert.ok(menu && panel, 'both layers must declare a z-index');
  assert.ok(Number(menu) > Number(panel), 'the settings menu was painted under the notification panel');
  assert.match(css, /@media\(max-width:480px\)\{[^@]*\.notification-panel\{inset-block-start:64px\}/, 'the panel opens just below the 56px bar, not at 122px');
});
