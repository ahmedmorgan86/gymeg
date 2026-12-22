import type { Metadata,Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./buttons.css";
import "./gymeg-design.css";
import UpdatePrompt from "./update-prompt";
import ErrorReporter from "./error-reporter";
import {servedBuild} from "./lib/served-build";
export const dynamic="force-dynamic";
export const metadata:Metadata={applicationName:"GymEG",appleWebApp:{capable:true,title:"GymEG",statusBarStyle:"black-translucent"},robots:{index:false,follow:false},verification:{google:process.env.GOOGLE_SITE_VERIFICATION,yandex:process.env.YANDEX_SITE_VERIFICATION,other:{...(process.env.BING_SITE_VERIFICATION?{"msvalidate.01":process.env.BING_SITE_VERIFICATION}:{})}},title:"GymEG — YOUR GYM. ONE SYSTEM.",description:"مساحة ناديك لإدارة الأعضاء والحضور والتجديد والتحصيل، مع GymEG Pulse.",manifest:"/manifest.webmanifest",icons:{icon:[{url:"/favicon.ico",sizes:"any"},{url:"/favicon.svg?v=20261029-gymeg-r2",type:"image/svg+xml"}],apple:"/icons/icon-180.png?v=20261029-gymeg-r2"}};
export const viewport:Viewport={themeColor:"#7C3AED"};
export default async function RootLayout({children}:Readonly<{children:React.ReactNode}>){const requestHeaders=await headers();const en=requestHeaders.get("x-gymeg-lang")==="en";
// The document carries the build that served it, so a tab can compare what it was given with what
// the server answers now (build-guard). One expression for both sides: lib/served-build.
const build=servedBuild();
return <html lang={en?"en":"ar"} dir={en?"ltr":"rtl"}><body>{children}<UpdatePrompt servedBuild={build}/><ErrorReporter servedBuild={build}/></body></html>;}
