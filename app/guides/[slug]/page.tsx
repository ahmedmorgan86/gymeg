import type {Metadata} from 'next';
import {notFound,redirect} from 'next/navigation';
import {getChatGPTUser} from '../../chatgpt-auth';
import {commercialTransaction} from '../../lib/commercial';
import {findGuide,privateGuides} from '../../lib/guides';
import GuideView from '../guide-view';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'GymEG Guide | دليل GymEG'};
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
