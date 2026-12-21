import type {Metadata} from 'next';
import {LANG_COOKIE,resolveLang} from '../lib/lang-cookie';
import {cookies} from 'next/headers';

// Same reason as /sign-in: the root metadata would put an English title on the Arabic clubs screen
// and an Arabic description in an English link preview.
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}):Promise<Metadata>{
  const query=await searchParams;const en=resolveLang(query.lang,(await cookies()).get(LANG_COOKIE)?.value)==='en';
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
export default async function Clubs({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const query=await searchParams;const initialLang=resolveLang(query.lang,(await cookies()).get(LANG_COOKIE)?.value) as const:undefined;const user=await requireChatGPTUser('/clubs');if(!commercialEnabled())notFound();const paymobAvailable=Boolean(platformPaymobKeys());return <CommercialPanel initialData={await commercialDirectory(user)} paymobAvailable={paymobAvailable} billingPhone={paymobAvailable?user.billingPhone:undefined} initialLang={initialLang}/>;}
