import type { Metadata,Viewport } from "next";
import { cookies, headers } from "next/headers";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import "./globals.css";
import "./buttons.css";
import "./gymeg-design.css";
import "./design-kit.css";
import UpdatePrompt from "./update-prompt";
import ErrorReporter from "./error-reporter";
import {servedBuild} from "./lib/served-build";
import {PUBLIC_THEME_BOOTSTRAP,PUBLIC_THEME_COOKIE,validPublicTheme} from "./lib/public-theme-bootstrap";
export const dynamic="force-dynamic";
export const metadata:Metadata={applicationName:"GymEG",appleWebApp:{capable:true,title:"GymEG",statusBarStyle:"black-translucent"},robots:{index:false,follow:false},verification:{google:process.env.GOOGLE_SITE_VERIFICATION,yandex:process.env.YANDEX_SITE_VERIFICATION,other:{...(process.env.BING_SITE_VERIFICATION?{"msvalidate.01":process.env.BING_SITE_VERIFICATION}:{})}},title:"GymEG — YOUR GYM. ONE SYSTEM.",description:"مساحة ناديك لإدارة الأعضاء والحضور والتجديد والتحصيل، مع GymEG Pulse.",manifest:"/manifest.webmanifest",icons:{icon:[{url:"/favicon.ico",sizes:"any"},{url:"/favicon.svg?v=20261029-gymeg-r2",type:"image/svg+xml"}],apple:"/icons/icon-180.png?v=20261029-gymeg-r2"}};
export const viewport:Viewport={themeColor:"#7C3AED"};
// The route's own client chunks, recorded at build time by scripts/record-page-chunks.mjs.
// Next requests them only after the router boots, so on a slow link they queue behind the whole
// framework: measured on the serving build, the framework finished at 8.7 s and the page's 41 KB
// of chunks started at 8.96 s and ended at 10.3 s. Preloading them at low priority lets them
// download beside the framework without pushing CSS or fonts back. A missing map (a dev run, or a
// build without the postbuild step) simply means no preloads.
let pageChunkMap:Record<string,string[]>|null|undefined;
function pageChunkPreloads(route:string):string[]{
 if(pageChunkMap===undefined){
  try{pageChunkMap=JSON.parse(readFileSync(join(process.cwd(),"public","_perf","page-chunks.json"),"utf8")) as Record<string,string[]>;}
  catch{pageChunkMap=null;}
 }
 // The /en aliases render the same route: fall back to the page without the prefix.
 const files=pageChunkMap?.[route]??(route.startsWith('/en')?pageChunkMap?.[route.slice(3)||'/']:undefined);
 return Array.isArray(files)?files:[];
}
export default async function RootLayout({children}:Readonly<{children:React.ReactNode}>){const requestHeaders=await headers();const en=requestHeaders.get("x-gymeg-lang")==="en";
// The document carries the build that served it, so a tab can compare what it was given with what
// the server answers now (build-guard). One expression for both sides: lib/served-build.
const build=servedBuild();
// A public page carries the reader's palette from the served HTML, not from a client effect:
// the cookie below is the client's own mirror of its stored choice, and the inline script covers
// the visits the cookie cannot (first visit, cleared cookie, a choice made in another tab).
// Account surfaces never take this attribute: their club theme owns the palette.
const publicSurface=requestHeaders.get("x-gymeg-public-surface")==="1";
const storedTheme=publicSurface?(await cookies()).get(PUBLIC_THEME_COOKIE)?.value:undefined;
const theme=validPublicTheme(storedTheme)?storedTheme:null;
const nonce=requestHeaders.get("x-nonce")??undefined;
const publicRoute=requestHeaders.get("x-gymeg-path")??"";
const pageChunks=publicSurface?pageChunkPreloads(publicRoute):[];
return <html lang={en?"en":"ar"} dir={en?"ltr":"rtl"} data-theme={theme??undefined} style={theme?{colorScheme:theme}:undefined}>{publicSurface?<head><script nonce={nonce} dangerouslySetInnerHTML={{__html:PUBLIC_THEME_BOOTSTRAP}}/>{pageChunks.map(src=><link key={src} rel="preload" href={src} as="script" fetchPriority="low" nonce={nonce}/>)}</head>:null}<body>{children}<UpdatePrompt servedBuild={build}/><ErrorReporter servedBuild={build}/></body></html>;}
