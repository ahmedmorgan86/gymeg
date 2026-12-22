import sharp from 'sharp';

/**
 * The logo that goes into a report, scaled down for the document.
 *
 * A club's logo is stored once, at full size, for the app and for printing: the live club's is an
 * 800,704-byte PNG, and the full report embeds it as base64 in the document - 1,067,630 characters
 * of the 1,291,184-byte document, 82.7% of it. The stored logo is not touched here; this returns a
 * smaller copy for this document only.
 *
 * 128px is the starting point, not a rule: the printed page is what has to stay readable, so the
 * caller can ask for a larger box if 128 looks soft on paper. Anything that is not a data-URL PNG
 * comes back unchanged, so a caller can pass the value straight through.
 */
export async function reportLogo(logo: string | null | undefined, max = 128): Promise<string | null> {
  if (typeof logo !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)) return null;
  try {
    const bytes = Buffer.from(logo.slice('data:image/png;base64,'.length), 'base64');
    const small = await sharp(bytes).resize(max, max, {fit: 'inside', withoutEnlargement: true}).png({compressionLevel: 9}).toBuffer();
    // A re-encode is not always smaller: a logo already at or below the box can come back a few
    // bytes larger, and shipping that would make the document bigger for no gain. Keep the one we
    // have unless the copy actually wins.
    if (small.length >= bytes.length) return logo;
    return `data:image/png;base64,${small.toString('base64')}`;
  } catch {
    return logo;
  }
}
