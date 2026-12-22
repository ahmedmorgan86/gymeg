import {createHash} from 'node:crypto';
import {ogImageJpegBase64} from '../../lib/og-image-data.ts';

export const runtime='nodejs';
export const dynamic='force-static';

// Serves the approved share card at a dated /images/ URL so link previews pick the new
// picture up instead of a cached copy of the old one. See og-image-data.ts for why the
// bytes live in code.
const bytes=Buffer.from(ogImageJpegBase64,'base64');
const etag='"'+createHash('sha256').update(bytes).digest('hex')+'"';

export function GET(request:Request){
 const headers={'Content-Type':'image/jpeg','Content-Length':String(bytes.length),ETag:etag,'Cache-Control':'public, max-age=31536000, immutable'};
 if(request.headers.get('if-none-match')===etag)return new Response(null,{status:304,headers});
 return new Response(new Uint8Array(bytes),{status:200,headers});
}
