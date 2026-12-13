import type {Metadata} from 'next';
import {permanentRedirect} from 'next/navigation';
import LegalPage from '../legal-page';
import {legalMetadata} from '../lib/seo';

export const dynamic='force-dynamic';

// English lives at /en/privacy; see the note in app/terms/page.tsx.
function wantsEnglish(lang?:string|string[]){const requested=Array.isArray(lang)?lang[0]:lang;return requested==='en';}

export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string|string[]}>}):Promise<Metadata>{
 const {lang}=await searchParams;
 if(wantsEnglish(lang))permanentRedirect('/en/privacy');
 return legalMetadata('privacy',false);
}

export default async function PrivacyPage({searchParams}:{searchParams:Promise<{lang?:string|string[]}>}){
 const {lang}=await searchParams;
 if(wantsEnglish(lang))permanentRedirect('/en/privacy');
 return <LegalPage kind="privacy"/>;
}
