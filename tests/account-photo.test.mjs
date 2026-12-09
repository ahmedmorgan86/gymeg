import {test} from 'node:test';
import assert from 'node:assert/strict';
import {photoNeedsFetch} from '../app/lib/account-photo.ts';

// The console used to render an initial because a null photo was treated as a real answer,
// so the menu never asked /api/account/avatar and a signed-in owner lost their Google picture.
test('a missing or empty photo asks the account endpoint', () => {
  assert.equal(photoNeedsFetch(undefined), true, 'no prop passed');
  assert.equal(photoNeedsFetch(null), true, 'explicit null');
  assert.equal(photoNeedsFetch(''), true, 'empty string');
});

test('a real address is used as given, without another fetch', () => {
  assert.equal(photoNeedsFetch('https://lh3.googleusercontent.com/a/abc=s96-c'), false);
  assert.equal(photoNeedsFetch('data:image/webp;base64,AAAA'), false);
});
