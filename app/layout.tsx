import type { Metadata,Viewport } from "next";
import { cookies, headers } from "next/headers";
import "./globals.css";
import "./buttons.css";
import "./gymeg-design.css";
import "./design-kit.css";
import UpdatePrompt from "./update-prompt";
import ErrorReporter from "./error-reporter";
import {servedBuild} from "./lib/served-build";
import {bootBeaconScript} from "./lib/boot-beacon";
import {PUBLIC_THEME_BOOTSTRAP,PUBLIC_THEME_COOKIE,TEXT_SIZE_BOOTSTRAP,validPublicTheme} from "./lib/public-theme-bootstrap";
export const dynamic="force-dynamic";
export const metadata:Metadata={applicationName:"GymEG",appleWebApp:{capable:true,title:"GymEG",statusBarStyle:"black-translucent"},robots:{index:false,follow:false},verification:{google:process.env.GOOGLE_SITE_VERIFICATION,yandex:process.env.YANDEX_SITE_VERIFICATION,other:{...(process.env.BING_SITE_VERIFICATION?{"msvalidate.01":process.env.BING_SITE_VERIFICATION}:{})}},title:"GymEG — YOUR GYM. ONE SYSTEM.",description:"مساحة ناديك لإدارة الأعضاء والحضور والتجديد والتحصيل، مع GymEG Pulse.",manifest:"/manifest.webmanifest",icons:{icon:[{url:"/favicon.ico",sizes:"any"},{url:"/favicon.svg?v=20261029-gymeg-r2",type:"image/svg+xml"}],apple:"/icons/icon-180.png?v=20261029-gymeg-r2"}};
export const viewport:Viewport={themeColor:"#7C3AED"};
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
// The beacon goes first in the head, before any bundle: a boot that dies before React mounts is
// exactly the boot nobody could see (24 December).
return <html lang={en?"en":"ar"} dir={en?"ltr":"rtl"} data-theme={theme??undefined} style={theme?{colorScheme:theme}:undefined}><head><link rel="preload" href="/fonts/cairo-var-ar-latin-v2.woff2" as="font" type="font/woff2" crossOrigin="anonymous"/>{en?<link rel="preload" href="/fonts/montserrat-latin-v2.woff2" as="font" type="font/woff2" crossOrigin="anonymous"/>:null}<script nonce={nonce} dangerouslySetInnerHTML={{__html:(publicSurface?PUBLIC_THEME_BOOTSTRAP:"")+TEXT_SIZE_BOOTSTRAP}}/><script nonce={nonce} dangerouslySetInnerHTML={{__html:bootBeaconScript(build)}}/></head><body>{children}<UpdatePrompt servedBuild={build}/><ErrorReporter servedBuild={build}/></body></html>;}
