import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../app/sign-in/login.module.css', import.meta.url), 'utf8');
const GUARD = '@media(min-width:900px) and (max-height:960px)';

// The crawl's fitsViewport check on /sign-in failed from 20 December 2026: the premium split
// re-declared .shell and .formCol padding after the height-compaction rules at the top of the
// file, so at 1280x800 the card measured 773px and the page 897px against an 800px screen. The
// guard only works while it is the last word on those paddings, which is what this asserts.
test('the short-viewport height guard comes after the padding it has to override', () => {
  const premium = css.indexOf('.shell{padding:32px 24px}');
  const guard = css.indexOf(GUARD);
  assert.notEqual(premium, -1, 'the premium split still sets .shell padding');
  assert.notEqual(guard, -1, 'the short-viewport height guard is present');
  assert.ok(guard > premium, 'the height guard must come after the premium padding, or it loses the cascade');
});

test('the height guard compacts the boxes that make the card too tall to fit', () => {
  const guard = css.slice(css.indexOf(GUARD));
  assert.match(guard, /\.shell\{padding:10px 12px\}/);
  assert.match(guard, /\.formCol\{padding:14px 24px 12px\}/);
  assert.match(guard, /\.heroShots\{padding:12px 24px 12px\}/);
  assert.match(guard, /\.card input\{min-height:46px\}/);
});
