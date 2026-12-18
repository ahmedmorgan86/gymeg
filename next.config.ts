import type {NextConfig} from 'next';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
// The report preview renders /api/reports/export in an iframe on our own origin, so that one path
// is the single exception to the app-wide refusal to be framed, and it is framed by ourselves only.
// The global rule below excludes it by name: two matching rules would send two X-Frame-Options
// values, which browsers treat as invalid, and that is how this broke in the first place.
const PREVIEW_FRAME_PATH='/api/reports/export';
const securityHeaders=[
 {key:'X-Content-Type-Options',value:'nosniff'},
 {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
 {key:'Permissions-Policy',value:'camera=(self), microphone=(self), geolocation=(), payment=()'},
 {key:'Strict-Transport-Security',value:'max-age=63072000; includeSubDomains; preload'},
 {key:'Cross-Origin-Resource-Policy',value:'same-site'}
 // Content-Security-Policy (with per-request script nonce) is enforced dynamically in proxy.ts.
];

// Older builds stay reachable by URL for a while after they leave the bundle: a mirror that pulls
// the repository keeps serving files it already has. Every retired build now points at the build
// that replaced it, so an old link can never hand someone an outdated installer.
function staleDownloads(){
 const retired:{app:string;versions:string[];current:string}[]=[
  {app:'Members',versions:['1.1.12','1.1.13','1.1.14','1.1.15','1.1.16','1.1.17','1.1.22','1.1.23-diag','1.1.24-safe','1.1.24','1.1.25','1.1.26','1.1.27'],current:'1.1.28'},
  {app:'Manager',versions:['1.1.13','1.1.14','1.1.16','1.1.17','1.1.18','1.1.23','1.1.25'],current:'1.1.26'},
  {app:'Support',versions:['1.0.13','1.0.14','1.0.16','1.0.17','1.0.18','1.0.23','1.0.25'],current:'1.0.26'},
 ];
 return retired.flatMap(({app,versions,current})=>versions.map(version=>({
  source:`/downloads/GymEG-${app}-Android-${version}.apk`,
  destination:`/downloads/GymEG-${app}-Android-${current}.apk`,
  permanent:false,
 })));
}

// The build id is inlined into the client bundle so a static file under /embed/ can be
// requested at a URL that changes with every build. Without it a phone keeps the old file for
// the whole browser cache window and a fix looks deployed while nobody receives it.
const buildId=process.env.VERCEL_GIT_COMMIT_SHA||process.env.VERCEL_DEPLOYMENT_ID||process.env.NEXT_DEPLOYMENT_ID||'local';

// The embed URL is versioned by the embed file's own bytes, not by the build id. The standby VM
// builds inside a container that is handed build.env only, so the build id there is the literal
// "local" on every build and the URL never changed (measured on the served page, 15 Dec 01:44).
// A content hash changes exactly when the file changes, on any host, with no build environment.
const embedVersion=(()=>{
 try{
  return createHash('sha256').update(readFileSync(join(process.cwd(),'public/embed/gymeg-assistant.js'))).digest('hex').slice(0,12);
 }catch{
  return buildId;
 }
})();

const config:NextConfig={output:'standalone',env:{NEXT_PUBLIC_BUILD_ID:buildId,NEXT_PUBLIC_EMBED_VERSION:embedVersion},images:{dangerouslyAllowSVG:true,contentDispositionType:'inline',contentSecurityPolicy:"default-src 'none'; style-src 'unsafe-inline'; sandbox;",localPatterns:[{pathname:'/images/**',search:'?v=20261029-gymeg-r2'},{pathname:'/icons/**',search:'?v=20261029-gymeg-r2'},{pathname:'/icons/**',search:'?v=20261030-role-icons'},{pathname:'/**',search:''},{pathname:'/images/**',search:'?v=20261027'},{pathname:'/images/**',search:'?v=20261028-gymeg'},{pathname:'/images/**',search:'?v=20261029-gymeg'},{pathname:'/icons/**',search:'?v=20261027'},{pathname:'/icons/**',search:'?v=20261028-gymeg'},{pathname:'/icons/**',search:'?v=20261029-gymeg'}]},async redirects(){return[{source:'/about',destination:'/',permanent:true},
 // /compare and /guides only ever had child pages, so a guessed address used to 404.
 // Temporary redirects: a real index may exist later.
 {source:'/sign-up',destination:'/sign-in?register=1',permanent:false},{source:'/compare',destination:'/features',permanent:false},{source:'/en/compare',destination:'/en/features',permanent:false},
 {source:'/guides',destination:'/#downloads',permanent:false},{source:'/en/guides',destination:'/en/about#downloads',permanent:false},{source:'/en/guides/windows',destination:'/guides/windows?lang=en',permanent:false},
...staleDownloads()];},
async headers(){return[
  // The public pages are the same for every visitor, so they can be held at the edge for five
  // minutes and served stale for a day while they refresh. Everything with a session, a member or
  // a club in it keeps no-store: those must never be cached, by us or by anyone in front of us.
  ...PUBLIC_CACHE_PATHS.map((source)=>({source,headers:[{key:'Cache-Control',value:'public, s-maxage=300, stale-while-revalidate=86400'}]})),
  {source:PREVIEW_FRAME_PATH,headers:[...securityHeaders,{key:'X-Frame-Options',value:'SAMEORIGIN'}]},{source:'/:path((?!api/reports/export$).*)',headers:[...securityHeaders,{key:'X-Frame-Options',value:'DENY'}]},{source:'/(fonts|icons|images|music|voices)/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},{source:'/embed/:path*',headers:[{key:'Cache-Control',value:'public, max-age=60, must-revalidate'}]},{source:'/manuals/:path*',headers:[{key:'Cache-Control',value:'public, max-age=3600, stale-while-revalidate=86400'}]},{source:'/downloads/:file*.apk',headers:[{key:'Content-Type',value:'application/vnd.android.package-archive'},{key:'Content-Disposition',value:'attachment'},{key:'Cache-Control',value:'public, max-age=300, must-revalidate'}]},{source:'/downloads/:file*.json',headers:[{key:'Cache-Control',value:'no-store'}]}];},serverExternalPackages:['firebase-admin'],poweredByHeader:false,outputFileTracingRoot:process.cwd(),outputFileTracingIncludes:{'/*':['./public/icons/icon-512.png','./public/fonts/cairo-0.ttf','./public/fonts/cairo-3.ttf']},webpack(config){
  // Human's node export otherwise pulls native TensorFlow into the SSR build.
  // Camera inference is loaded only on demand in the client component.
  config.resolve.alias={...config.resolve.alias,'@vladmandic/human$':join(process.cwd(),'node_modules/@vladmandic/human/dist/human.esm.js')};
  return config;
}};

// Pages that look the same to everyone: marketing, pricing, features, the guides, the legal pages
// and the demo. The Arabic and English trees both, and the trailing-slash forms Next serves.
const PUBLIC_CACHE_PATHS = [
  '/',
  '/features', '/en/features',
  '/pricing', '/en/pricing',
  '/en/about',
  '/en/downloads',
  '/demo',
  '/terms', '/en/terms',
  '/privacy', '/en/privacy',
];
export default config;
