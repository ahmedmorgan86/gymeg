import {workspaceRequested} from './lib/navigation';
import {redirect} from 'next/navigation';
import {cookies} from 'next/headers';
import {commercialEnabled,commercialContext} from './lib/commercial';
import {CommercialError} from './lib/licensing';
import Workspace from "./workspace-lazy";
import {authState} from "./chatgpt-auth";
import ServiceDown from "./service-down";
import PublicSite from "./public-site";
import {publishedPlans} from './lib/public-plans';
import {BRAND_COOKIE,readBrandCookie} from './lib/brand-cookie';
import {homeMetadata} from './lib/seo';
type HomeProps={searchParams:Promise<Record<string,string|string[]|undefined>>};
export async function generateMetadata({searchParams}:HomeProps){if(workspaceRequested(await searchParams)&&(await authState()).user)return{robots:{index:false,follow:false},other:{'gymos-offline-shell':'1'}};return homeMetadata();}
export const dynamic="force-dynamic";
// A boot that never answers is a screen that never opens: on 24 December a reception screen sat on
// the splash for 96 seconds, 1 load in 3, because one of the server awaits below hung with no
// ceiling. Eight seconds is enough for a healthy boot; past that the person gets the honest outage
// screen with one action instead of an endless "finding your club's rhythm".
const BOOT_WAIT_MS=8000;
function bounded<T>(work:Promise<T>,ms=BOOT_WAIT_MS):Promise<T>{
  return Promise.race([work,new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('boot-timeout')),ms))]);
}
export default async function Home({searchParams}:HomeProps){
  // The landing shows the published plan catalogue beside its questions, so a price edit
  // reaches the home page on the next request instead of waiting for a copy change.
  if(!workspaceRequested(await searchParams))return <PublicSite en={false} plans={await publishedPlans()}/>;
  let auth:Awaited<ReturnType<typeof authState>>;
  try{auth=await bounded(authState());}catch{return <ServiceDown/>;}
  const {user,outage}=auth;
  if(outage)return <ServiceDown/>;
  if(!user)redirect('/sign-in');
  if(commercialEnabled()){
    try{
      await bounded(commercialContext(user,(await cookies()).get('gymos-space')?.value,(await cookies()).get('gymos-support')?.value));
    }catch(error){
      if(error instanceof CommercialError&&error.code==='maintenance')redirect('/maintenance');if(error instanceof CommercialError&&['chooseClub','supportExpired','trialExpired','forbidden','notFound'].includes(error.code))redirect('/clubs');
      if(error instanceof Error&&error.message==='boot-timeout')return <ServiceDown/>;
      throw error;
    }
  }
  // The splash is drawn on the server, so the club's own logo has to be known before the packet
  // arrives: the cookie carries the name and the logo's version, validated here because the browser
  // writes it. No cookie (a new visitor, a club with no logo) falls back to the app mark.
  return <Workspace initialBrand={readBrandCookie((await cookies()).get(BRAND_COOKIE)?.value)}/>;
}
