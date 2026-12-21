import type {Metadata} from 'next';

// Same reason as /sign-in: the root metadata would put an English title on the Arabic clubs screen
// and an Arabic description in an English link preview.
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}):Promise<Metadata>{
  const query=await searchParams;const en=query.lang==='en';
  return {
    title:en?'Your clubs — GymEG':'أنديتك — GymEG',
    description:en?'Your clubs on GymEG: subscription state, members, branches and everything your club runs on.':'أنديتك في GymEG: حالة الاشتراك والأعضاء والفروع وكل ما يديره ناديك.',
    robots:{index:false,follow:false},
  };
}

import {notFound} from 'next/navigation';
import {requireChatGPTUser} from '../chatgpt-auth';
import {commercialEnabled,commercialDirectory} from '../lib/commercial';
import {platformPaymobKeys} from '../lib/platform-paymob';
import CommercialPanel from '../commercial-panel';
export const dynamic='force-dynamic';
export default async function Clubs({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const query=await searchParams;const initialLang=query.lang==='en'?'en' as const:undefined;const user=await requireChatGPTUser('/clubs');if(!commercialEnabled())notFound();const paymobAvailable=Boolean(platformPaymobKeys());return <CommercialPanel initialData={await commercialDirectory(user)} paymobAvailable={paymobAvailable} billingPhone={paymobAvailable?user.billingPhone:undefined} initialLang={initialLang}/>;}
