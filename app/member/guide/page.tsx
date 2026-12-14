import type {Metadata} from 'next';
import GuideView from '../../guides/guide-view';
import {siteOrigin} from '../../lib/seo';
export const dynamic='force-dynamic';
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
 const {lang}=await searchParams,en=lang==='en',origin=siteOrigin();
 const arPath='/member/guide',enPath=arPath+'?lang=en';
 return {metadataBase:new URL(origin),title:'GymEG Members Guide | دليل الأعضاء',robots:{index:false,follow:false},alternates:{canonical:origin+(en?enPath:arPath),languages:{ar:origin+arPath,en:origin+enPath,'x-default':origin+arPath}}};
}
export default async function Page({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams;
 return <GuideView slug="members" en={lang==='en'}/>;
}
