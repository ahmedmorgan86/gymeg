import type {Metadata} from 'next';
import {permanentRedirect} from 'next/navigation';
import LegalPage from '../legal-page';
import {legalMetadata} from '../lib/seo';

export const dynamic='force-dynamic';

// English lives at /en/terms, where the served document is already lang="en" dir="ltr".
// A ?lang=en request goes there instead of flipping the Arabic document with a script.
function wantsEnglish(lang?:string|string[]){const requested=Array.isArray(lang)?lang[0]:lang;return requested==='en';}

export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string|string[]}>}):Promise<Metadata>{
 const {lang}=await searchParams;
 if(wantsEnglish(lang))permanentRedirect('/en/terms');
 return legalMetadata('terms',false);
}

export default async function TermsPage({searchParams}:{searchParams:Promise<{lang?:string|string[]}>}){
 const {lang}=await searchParams;
 if(wantsEnglish(lang))permanentRedirect('/en/terms');
 return <LegalPage kind="terms"/>;
}
