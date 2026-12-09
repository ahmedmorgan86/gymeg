import {photoDataUrlKind,photoWebpEnabled,stripWebpMetadata} from './photo-data-url.ts';
export function validateMemberPhotoFile(file:Pick<File,'type'|'size'>){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>12*1024*1024)throw Error('photoFile');
}
/** Member photo contract: 512x512 square, WebP q0.90 first, JPEG q0.85 as the fallback for a browser that cannot
 * encode WebP. Cap stays 96,000 data-URL chars, unchanged from the 320px era: measured in Chrome on real photo
 * content, 512 WebP q0.90 peaks at 66,415 chars and 512 JPEG q0.85 peaks at 75,047, so both fit the cap and the
 * ladder only has to drop a rung on unusually busy frames. 512 keeps 2.6x the pixels of 320, which is the real
 * quality gain; the codec change alone was only bytes. Shared with domain/backup validation and the
 * gymos.gym_photos CHECK constraint - change all together. */
export const MEMBER_PHOTO_MAX=96000;
export const MEMBER_PHOTO_SIZE=512;
/** Default OFF (same flag as server admission, NEXT_PUBLIC_PHOTO_WEBP). Servers must accept WebP (photo-data-url.ts) before clients may emit it: an older server rejects a WebP photo with 'invalid'. */
export function memberPhotoPreferWebp(){return photoWebpEnabled();}
const MEMBER_PHOTO_QUALITIES=[.85,.75,.65] as const;
/** WebP starts a rung HIGHER than JPEG: measured in Chrome on real photo content, WebP q0.90 is still
 * smaller than the JPEG q0.85 we ship today (24.7 KB vs 25.3 KB on a photo crop, 5.5 KB vs 8.7 KB on a product
 * shot) while carrying 2.2-3.6 dB more signal. WebP q0.95 was 21% larger overall than JPEG q0.85, so 0.90 is the
 * ceiling that keeps the promise: better quality than today at fewer bytes. The cap is unchanged. */
const MEMBER_PHOTO_WEBP_QUALITIES=[.9,.8,.7] as const;
/** Shared encoder for both capture and upload: same size, same ladder, same cap.
 * Tries the approved quality first, degrades only when the result would exceed
 * the cap, and throws photoSize when even the last rung is too large. */
export function encodeMemberPhoto(draw:(ctx:CanvasRenderingContext2D,size:number)=>void){
 const canvas=document.createElement('canvas');canvas.width=MEMBER_PHOTO_SIZE;canvas.height=MEMBER_PHOTO_SIZE;const ctx=canvas.getContext('2d');if(!ctx)throw Error('photoDecode');
 ctx.fillStyle='#ffffff';ctx.fillRect(0,0,MEMBER_PHOTO_SIZE,MEMBER_PHOTO_SIZE);draw(ctx,MEMBER_PHOTO_SIZE);
 if(memberPhotoPreferWebp()){// Opt-in: only once every server and restore path accepts WebP. Browsers that cannot encode WebP return PNG, which fails the byte check and falls through to the JPEG ladder.
  for(const quality of MEMBER_PHOTO_WEBP_QUALITIES){const value=stripWebpMetadata(canvas.toDataURL('image/webp',quality));if(photoDataUrlKind(value,MEMBER_PHOTO_MAX,MEMBER_PHOTO_SIZE)==='webp')return value;}
 }
 for(const quality of MEMBER_PHOTO_QUALITIES){const value=canvas.toDataURL('image/jpeg',quality);if(/^data:image\/jpeg;base64,\/9j\//.test(value)&&value.length<=MEMBER_PHOTO_MAX)return value;}
 throw Error('photoSize');
}
/** Decode locally and re-encode pixels as a JPEG, stripping source metadata. */
export async function memberPhotoFromFile(file:File){
 validateMemberPhotoFile(file);const url=URL.createObjectURL(file);
 try{
  const image=new window.Image();await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error('photoDecode'));image.src=url;});
  const w=image.naturalWidth,h=image.naturalHeight;if(!w||!h||w*h>40_000_000)throw Error('photoDimensions');
  const side=Math.min(w,h);
  return encodeMemberPhoto((ctx,size)=>ctx.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,size,size));
 }finally{URL.revokeObjectURL(url);}
}
