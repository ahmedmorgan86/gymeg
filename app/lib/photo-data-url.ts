/** Byte-level validation of stored photo data URLs.
 *
 * JPEG keeps the EXACT legacy rule (prefix regex plus the caller's length cap), so nothing a
 * legacy client or backup could store is rejected. WebP is new and is checked on its decoded
 * bytes, not by prefix: strict padded base64, RIFF container whose declared size equals the
 * real size, a single lossy (VP8) or lossless (VP8L) image chunk whose declared size closes the
 * file exactly, a valid bitstream signature, and dimensions inside the caller's bound.
 * A VP8X (extended) container is accepted when its flag byte declares no ICC profile, no EXIF/XMP
 * metadata and no animation, and either a single image chunk closes the file or - with the alpha flag
 * set - an ALPH chunk of a sane size is followed by an image chunk that closes it. Chrome's canvas
 * encoder wraps even an opaque still in VP8X, so refusing the container outright meant no WebP photo
 * was ever stored; and a product photo with a transparent background is a supported result, so alpha
 * is carried rather than refused. A stored photo still never carries metadata or frames.
 *
 * The container check is NOT a decode: a fabricated header with no valid bitstream passes it. Full decode is photo-decode.ts (server).
 *
 * Pure functions, no Buffer or atob: this runs in the browser, in domain.ts and on the server. */
export type PhotoKind='jpeg'|'webp';
/** WebP admission is ON by default: new photos are stored as WebP, and every validator accepts WebP plus the
 * legacy JPEG it has always accepted (old rows, old backups). NEXT_PUBLIC_PHOTO_WEBP=0 is the escape hatch that
 * restores the legacy JPEG-only rule, read per call so a single deployment can be switched without a rebuild of
 * the callers. Server-side full decode runs at each admission point (photo-admission.ts -> photo-decode.ts). */
export function photoWebpEnabled(){return !(typeof process!=='undefined'&&process.env.NEXT_PUBLIC_PHOTO_WEBP==='0');}
const JPEG=/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/;
const WEBP=/^data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})$/;
const ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function head(b64:string,bytes:number){
 const out:number[]=[];
 for(let i=0;i+3<b64.length&&out.length<bytes;i+=4){
  const a=ALPHABET.indexOf(b64[i]),b=ALPHABET.indexOf(b64[i+1]),c=ALPHABET.indexOf(b64[i+2]),d=ALPHABET.indexOf(b64[i+3]);
  out.push((a<<2)|(b>>4),((b&15)<<4)|(c>>2),((c&3)<<6)|d);
 }
 return out;
}
const u32=(h:number[],o:number)=>(h[o]|(h[o+1]<<8)|(h[o+2]<<16)|(h[o+3]<<24))>>>0;
const tag=(h:number[],o:number)=>String.fromCharCode(h[o],h[o+1],h[o+2],h[o+3]);
/** Returns 'jpeg' | 'webp' when the value is an acceptable photo, otherwise null.
 * `max` is the data-URL character cap, `maxSide` the largest accepted WebP width/height. */
export function photoDataUrlKind(value:unknown,max:number,maxSide:number):PhotoKind|null{
 if(typeof value!=='string'||value.length>max)return null;
 if(JPEG.test(value))return 'jpeg';
 if(!photoWebpEnabled())return null;
 const m=WEBP.exec(value);if(!m)return null;
 const b64=m[1];if(b64.length%4!==0)return null;
 const pad=b64.endsWith('==')?2:b64.endsWith('=')?1:0;
 const total=b64.length/4*3-pad;
 if(total<30)return null;
 let h=head(b64,48);
 if(tag(h,0)!=='RIFF'||tag(h,8)!=='WEBP')return null;
 if(u32(h,4)!==total-8)return null;
 // A plain image is a single VP8/VP8L chunk. Chrome's canvas encoder wraps even an opaque still in a VP8X
 // (extended) container, so VP8X is accepted only when its flag byte declares no ICC profile, no alpha, no
 // EXIF/XMP metadata and no animation, and the very next chunk closes the file exactly: a stored photo may
 // carry no frames, no transparency and no metadata. Everything else still falls through to the JPEG ladder.
 let off=12,alpha=false;
 if(tag(h,12)==='VP8X'){
  if(u32(h,16)!==10)return null;
  if((h[20]&0x2e)!==0)return null; // ICC 0x20, EXIF 0x08, XMP 0x04, animation 0x02 stay refused
  alpha=(h[20]&0x10)!==0;
  const canvasW=(h[24]|(h[25]<<8)|(h[26]<<16))+1,canvasH=(h[27]|(h[28]<<8)|(h[29]<<16))+1;
  if(canvasW<1||canvasH<1||canvasW>maxSide||canvasH>maxSide)return null;
  off=30;
 }
 // A transparent product photo is a supported result: the alpha flag is honoured when an ALPH chunk of a
 // sane size sits in front of the image and the image chunk still closes the file exactly. Anything else
 // in the flag byte is still refused, and the container is still checked, not decoded.
 if(alpha){
  if(tag(h,off)!=='ALPH')return null;
  const alphaSize=u32(h,off+4);
  if(alphaSize<1||alphaSize>total)return null;
  const alphaEnd=off+8+alphaSize+(alphaSize&1);
  if(alphaEnd+8>total)return null;
  h=head(b64,Math.min(total,alphaEnd+32)); // the image header runs to p+9 after alphaEnd+8, so 16 was two bytes short
  off=alphaEnd;
 }
 const kind=tag(h,off),size=u32(h,off+4),p=off+8;
 if(kind!=='VP8 '&&kind!=='VP8L')return null;
 if(p+size+(size&1)!==total)return null;
 let w:number,hgt:number;
 if(kind==='VP8 '){
  if(h[p+3]!==0x9d||h[p+4]!==0x01||h[p+5]!==0x2a)return null;
  if((h[p]&1)!==0)return null; // key frame
  w=(h[p+6]|(h[p+7]<<8))&0x3fff;hgt=(h[p+8]|(h[p+9]<<8))&0x3fff;
 }else{
  if(h[p]!==0x2f)return null;
  const bits=u32(h,p+1);w=(bits&0x3fff)+1;hgt=((bits>>>14)&0x3fff)+1;
  // VP8L carries its own transparency flag: bit 28 is alpha_is_used, bits 29-31 are the version. A plain
  // lossless chunk has no ALPH chunk to check, so the flag is the only place the alpha shows up - and a
  // stored photo never carries transparency unless it arrived in a container the rule above admitted.
  if((bits&0x10000000)!==0)return null; // alpha_is_used
  if((bits>>>29)!==0)return null; // version must be 0
 }
 if(w<1||hgt<1||w>maxSide||hgt>maxSide)return null;
 return 'webp';
}

const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decodeB64(b64:string):Uint8Array|null{
 const out=new Uint8Array(b64.length/4*3);
 let o=0;
 for(let i=0;i<b64.length;i+=4){
  const a=B64.indexOf(b64[i]),b=B64.indexOf(b64[i+1]);
  const c=b64[i+2]==='='?-1:B64.indexOf(b64[i+2]),d=b64[i+3]==='='?-1:B64.indexOf(b64[i+3]);
  if(a<0||b<0||(c<0&&d>=0))return null;
  out[o++]=(a<<2)|(b>>4);
  if(c>=0)out[o++]=((b&15)<<4)|(c>>2);
  if(d>=0)out[o++]=((c&3)<<6)|d;
 }
 return out.subarray(0,o);
}
function encodeB64(bytes:Uint8Array):string{
 let out='';
 for(let i=0;i<bytes.length;i+=3){
  const a=bytes[i],b=bytes[i+1],c=bytes[i+2];
  out+=B64[a>>2]+B64[((a&3)<<4)|((b??0)>>4)]+(b===undefined?'=':B64[((b&15)<<2)|((c??0)>>6)])+(c===undefined?'=':B64[c&63]);
 }
 return out;
}
const ascii=(bytes:Uint8Array,at:number)=>String.fromCharCode(bytes[at],bytes[at+1],bytes[at+2],bytes[at+3]);
/** Rebuilds a canvas WebP as the plain single-image container the admission rule accepts: every chunk that is
 *  not the image itself is dropped (ICC profile, EXIF/XMP metadata, ALPH, animation) and the RIFF size is
 *  recomputed. Chrome's canvas encoder embeds an sRGB ICC profile in every WebP it produces, and a stored photo
 *  may carry no metadata at all, so the encoders clean the bytes before the validator sees them. Anything
 *  malformed is returned untouched and the validator then rejects it exactly as before. */
export function stripWebpMetadata(value:string):string{
 const m=WEBP.exec(value);if(!m)return value;
 const raw=decodeB64(m[1]);if(!raw||raw.length<20)return value;
 if(ascii(raw,0)!=='RIFF'||ascii(raw,8)!=='WEBP')return value;
 /* Rebuild the container keeping what draws the picture - the VP8X header, the ALPH chunk and the image
    chunk - and dropping EXIF, XMP and the ICC profile. An earlier version kept the image chunk alone,
    which threw the alpha away and decoded every transparent pixel black (measured on a product photo
    uploaded on 24 December: one VP8 chunk, corner rgb(0,0,0,255)). */
 const keep:Uint8Array[]=[];let off=12,image=false,alpha=false,dropped=false;
 while(off+8<=raw.length){
  const tag=ascii(raw,off);
  const size=raw[off+4]|(raw[off+5]<<8)|(raw[off+6]<<16)|(raw[off+7]<<24);
  if(size<0)return value;
  const end=off+8+size+(size&1);
  if(end>raw.length)return value;
  if(tag==='VP8X'){keep.push(raw.subarray(off,end));}
  else if(tag==='ALPH'){alpha=true;keep.push(raw.subarray(off,end));}
  else if(tag==='VP8 '||tag==='VP8L'){if(image)return value;image=true;keep.push(raw.subarray(off,end));}
  else if(tag==='ANIM'||tag==='ANMF')return value; // an animation is refused rather than rebuilt into a still
  else dropped=true;
  off=end;
 }
 if(!image)return value;
 if(!dropped)return value;
 const length=keep.reduce((sum,part)=>sum+part.length,12);
 const out=new Uint8Array(length);
 out[0]=82;out[1]=73;out[2]=70;out[3]=70;
 const riff=length-8;
 out[4]=riff&255;out[5]=(riff>>8)&255;out[6]=(riff>>16)&255;out[7]=(riff>>>24)&255;
 out[8]=87;out[9]=69;out[10]=66;out[11]=80;
 let at=12;
 for(const part of keep){out.set(part,at);at+=part.length;}
 // The VP8X flag byte: ICC 0x20, alpha 0x10, EXIF 0x08, XMP 0x04, animation 0x02. The three that were
 // just dropped are cleared, and the alpha flag follows whether an ALPH chunk survived.
 /* Every chunk that is not kept has just been removed, so no flag may survive except alpha: keeping
    the ICC bit (0x20) beside a container with no ICCP chunk produced a header that contradicted the
    file, and the validator refused the result. */
 if(ascii(out,12)==='VP8X')out[20]=alpha?0x10:0;
 return 'data:image/webp;base64,'+encodeB64(out);
}
export function isPhotoDataUrl(value:unknown,max:number,maxSide:number){return photoDataUrlKind(value,max,maxSide)!==null;}
/** Content type and bytes for serving a stored photo; null when it is not acceptable. */
export function photoResponse(value:unknown,max:number,maxSide:number):{type:'image/jpeg'|'image/webp';data:Buffer<ArrayBuffer>}|null{
 const kind=photoDataUrlKind(value,max,maxSide);if(!kind)return null;
 return {type:kind==='webp'?'image/webp':'image/jpeg',data:Buffer.from((value as string).split(',')[1],'base64')};
}
