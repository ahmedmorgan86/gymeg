import type {Metadata} from 'next';
import {notFound,redirect} from 'next/navigation';
import {getChatGPTUser} from '../../chatgpt-auth';
import {commercialTransaction} from '../../lib/commercial';
import {findGuide,privateGuides,publicGuideSlugs} from '../../lib/guides';
import GuideView from '../guide-view';
import {siteOrigin,indexingAllowed} from '../../lib/seo';
export const dynamic='force-dynamic';
// Each guide is one page in two languages, switched by ?lang=en, so each language needs its
// own canonical address and the pair needs a hreflang link instead of being read as a duplicate.
export async function generateMetadata({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {slug}=await params,{lang}=await searchParams,en=lang==='en',origin=siteOrigin();
 const arPath='/guides/'+slug,enPath=arPath+'?lang=en';
 return {metadataBase:new URL(origin),title:'GymEG Guide | دليل GymEG',robots:{index:publicGuideSlugs.includes(slug)&&indexingAllowed(),follow:publicGuideSlugs.includes(slug)&&indexingAllowed()},alternates:{canonical:origin+(en?enPath:arPath),languages:{ar:origin+arPath,en:origin+enPath,'x-default':origin+arPath}}};
}
export default async function Page({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{lang?:string}>}){
 const {slug}=await params,{lang}=await searchParams;
 if(!findGuide(slug))notFound();
 if(privateGuides.has(slug)){
  const u=await getChatGPTUser();
  if(!u)redirect('/support-login');
  if(!await commercialTransaction(u,async(_c,p)=>p))notFound();
 }
 return <GuideView slug={slug} en={lang==='en'}/>;
}
