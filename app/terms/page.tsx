import type {Metadata} from 'next';
import LegalPage from '../legal-page';
import {legalMetadata} from '../lib/seo';

export const dynamic='force-dynamic';

export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string|string[]}>}):Promise<Metadata>{
 const {lang}=await searchParams;
 const requested=Array.isArray(lang)?lang[0]:lang;
 return legalMetadata('terms',requested==='en');
}

export default async function TermsPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams;
 return <LegalPage kind="terms" en={lang==='en'}/>;
}
