// The sitemap's lastmod should say when the words on a page last changed. It used to say
// 2026-12-11 for every page, which tells a crawler that nothing has changed since then and is
// simply untrue: the home page changed on 15 Dec, pricing on 14 Dec, and the answer pages on
// 14 Dec. Each page now reports the date of the last commit that touched the file owning its
// text. Keep this map current when a page's copy changes; the guard test fails if a page that
// is in the sitemap has no date here.
export const ownerDates: Record<string, string> = {
  'app/public-site.tsx': '2026-12-15',
  'app/features/page.tsx': '2026-12-14',
  'app/pricing/page.tsx': '2026-12-14',
  'app/demo/page.tsx': '2026-12-15',
  'app/terms/page.tsx': '2026-12-14',
  'app/privacy/page.tsx': '2026-12-14',
  'app/lib/aeo-pages.ts': '2026-12-14',
  'app/lib/guides-data.json': '2026-12-14',
};

// Which file owns the text of each public page.
export const pageOwners: Record<string, string> = {
  '/': 'app/public-site.tsx',
  '/en/about': 'app/public-site.tsx',
  '/features': 'app/features/page.tsx',
  '/en/features': 'app/features/page.tsx',
  '/pricing': 'app/pricing/page.tsx',
  '/en/pricing': 'app/pricing/page.tsx',
  '/demo': 'app/demo/page.tsx',
  '/terms': 'app/terms/page.tsx',
  '/en/terms': 'app/terms/page.tsx',
  '/privacy': 'app/privacy/page.tsx',
  '/en/privacy': 'app/privacy/page.tsx',
};

export const aeoOwner = 'app/lib/aeo-pages.ts';
export const guideOwner = 'app/lib/guides-data.json';

export function lastModifiedForPage(path: string, fallback: string): string {
  const owner = pageOwners[path];
  return (owner && ownerDates[owner]) || fallback;
}
