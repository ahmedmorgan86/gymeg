import {photoDataUrlKind,photoWebpEnabled,stripWebpMetadata} from './photo-data-url.ts';
// The account photo is stored as a small data URL, so the browser does the work:
// square-crop the chosen file, draw it at 128px and step the quality down until the
// encoded image fits the cap. The server checks the size again.
export const AVATAR_SIZE = 128;
export const AVATAR_MAX_BYTES = 32 * 1024;

export async function resizeAvatar(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('unsupported');
  if (file.size > 12 * 1024 * 1024) throw new Error('tooLarge');
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('unsupported');
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bitmap.close?.();
  const fits = (dataUrl: string) => Math.floor((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75) <= AVATAR_MAX_BYTES;
  const maxChars = Math.ceil((AVATAR_MAX_BYTES * 4) / 3) + 64;
  // WebP first, one rung higher than the JPEG ladder (same reasoning as the member photo: at equal quality it is
  // smaller, so the same cap buys more signal). A browser that cannot encode WebP returns PNG, which the byte
  // check rejects, so the JPEG ladder below still produces the avatar exactly as it does today.
  if (photoWebpEnabled()) {
    for (const quality of [0.9, 0.8, 0.7]) {
      const dataUrl = stripWebpMetadata(canvas.toDataURL('image/webp', quality));
      if (fits(dataUrl) && photoDataUrlKind(dataUrl, maxChars, AVATAR_SIZE) === 'webp') return dataUrl;
    }
  }
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (fits(dataUrl)) return dataUrl;
  }
  throw new Error('tooLarge');
}
