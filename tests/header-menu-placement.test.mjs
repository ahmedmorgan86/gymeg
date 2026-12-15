import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeMenu} from '../app/lib/menu-placement.ts';

// The branch menu was clipped on the live site, so the placement is a rule with tests rather than a
// number typed into a stylesheet. Every case here is a position a real header menu can be in.

const anchor = (top, height = 44, left = 600, width = 155) => ({top, bottom: top + height, left, right: left + width, width});
const viewport = {width: 1280, height: 720};

test('it opens below the trigger when the whole menu fits', () => {
  const p = placeMenu(anchor(100), {width: 240, height: 200}, viewport);
  assert.equal(p.up, false);
  assert.equal(p.top, 152);
  assert.equal(p.left, 600);
  assert.equal(p.maxHeight, 200);
});

test('it opens upwards when there is no room below and there is above', () => {
  const p = placeMenu(anchor(600), {width: 240, height: 200}, viewport);
  assert.equal(p.up, true);
  assert.equal(p.top, 600 - 8 - 200);
  assert.equal(p.maxHeight, 200);
});

test('when neither side fits it takes the roomier side and scrolls inside it', () => {
  // 360px below the trigger against 284px above, so down is the roomier side even though the menu
  // fits neither way; it is capped to the 360 it has and scrolls inside that.
  const p = placeMenu(anchor(300), {width: 240, height: 600}, viewport);
  assert.equal(p.up, false);
  assert.equal(p.maxHeight, 360);
  assert.equal(p.top, 352);
  assert.ok(p.top + p.maxHeight <= viewport.height, 'the list ends inside the window');
});

test('a tall trigger low in the window opens above and stays inside it', () => {
  const p = placeMenu(anchor(600), {width: 240, height: 600}, viewport);
  assert.equal(p.up, true);
  assert.equal(p.maxHeight, 600 - 8 - 8);
  assert.ok(p.top >= 8);
});

test('a menu wider than the window is pulled back inside it', () => {
  const p = placeMenu(anchor(100, 44, 1100), {width: 360, height: 120}, {width: 1280, height: 720});
  assert.ok(p.left >= 8);
  assert.ok(p.left + 360 <= 1280 - 8);
});

test('in a right-to-left interface it lines up with the trigger end edge', () => {
  const p = placeMenu(anchor(100, 44, 600, 155), {width: 240, height: 120}, viewport, {rtl: true});
  assert.equal(p.left, 600 + 155 - 240);
});

test('the defaults keep the menu off the window edges', () => {
  const p = placeMenu(anchor(0, 44, 0), {width: 240, height: 400}, {width: 320, height: 400});
  assert.ok(p.top >= 8);
  assert.ok(p.left >= 8);
  assert.ok(p.maxHeight > 0);
});
