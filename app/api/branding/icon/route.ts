import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {currentBrand} from '../../../lib/server-branding';
export const runtime='nodejs';export const dynamic='force-dynamic';

/**
 * The club's icon at one of a fixed set of sizes.
 *
 * It used to answer `private, no-store` and re-encode the source with sharp on every single
 * request, so every page that showed the icon paid for the encode and the full body again. The
 * encoded bytes depend only on the brand logo and the size, so the ETag is a hash of exactly
 * those two things: a repeat request gets a 304 with no body, and the browser may keep the
 * result for an hour. The in-process map only spares sharp the work of encoding the same logo
 * twice in one instance's life; it holds a handful of small PNGs and is keyed by the same hash.
 */
const CACHE='private, max-age=3600, stale-while-revalidate=600';
const SIZES=[32,64,180,192,256,512];
const encoded=new Map<string,Uint8Array>();
const ENCODED_LIMIT=64;

async function encode(logo:string|null,size:number):Promise<Uint8Array>{
 const key=createHash('sha256').update(logo??'').update(':'+size).digest('hex');
 const hit=encoded.get(key);
 if(hit)return hit;
 const source=logo?Buffer.from(logo.slice(22),'base64'):await readFile(join(process.cwd(),'public/icons/icon-512.png'));
 const data=await sharp(source,{limitInputPixels:16777216}).resize(size,size,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
 const bytes=new Uint8Array(data);
 if(encoded.size>=ENCODED_LIMIT)encoded.delete(encoded.keys().next().value as string);
 encoded.set(key,bytes);
 return bytes;
}

export async function GET(request:Request){
 try{
  const requested=Number(new URL(request.url).searchParams.get('size'));
  const size=SIZES.includes(requested)?requested:192;
  const brand=await currentBrand(request);
  const logo=brand?.logo??null;
  const etag='"'+createHash('sha256').update(logo??'').update(':'+size).digest('hex')+'"';
  const headers:Record<string,string>={'ETag':etag,'Cache-Control':CACHE,'Vary':'Cookie','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
  const held=request.headers.get('if-none-match');
  if(held&&held.split(',').some((candidate)=>candidate.trim()===etag))return new Response(null,{status:304,headers});
  const data=await encode(logo,size);
  return new Response(data as unknown as BodyInit,{status:200,headers:{...headers,'Content-Type':'image/png'}});
 }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
}
