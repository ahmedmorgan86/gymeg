import {test} from 'node:test';
import assert from 'node:assert/strict';

// A sitemap that reports one frozen date for every page tells a crawler that nothing has
// changed since that day. Each page now reports the date of the last commit that touched the
// file owning its text, so every page in the sitemap must have one, and it must be a real date.
test('every page in the sitemap carries its own lastmod', async () => {
  const {default: sitemap} = await import('../app/sitemap.ts');
  const {ownerDates, pageOwners} = await import('../app/lib/content-dates.ts');
  const entries = sitemap();
  assert.ok(entries.length > 20, 'the sitemap should list the public pages, the answer pages and the guides');
  const dates = new Set();
  for (const entry of entries) {
    assert.match(String(entry.lastModified), /^\d{4}-\d{2}-\d{2}/, 'lastmod must be a date: ' + entry.url);
    dates.add(String(entry.lastModified).slice(0, 10));
  }
  assert.ok(dates.size > 1, 'the sitemap must not report one frozen date for every page');
  for (const [path, owner] of Object.entries(pageOwners)) {
    assert.ok(ownerDates[owner], 'no date recorded for ' + owner + ' (page ' + path + ')');
  }
});
