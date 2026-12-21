import {permanentRedirect} from 'next/navigation';

// The English forgot-password page is served by /forgot-password?lang=en, the same pattern as
// /en/sign-in. This alias exists because the /en prefix is what every other English page on this
// site uses, so a visitor who types or shares /en/forgot-password gets the form instead of a 404.
//
// The rules are the ones the other aliases follow: a permanent 308, an explicit ?lang= wins over
// the /en path, and every other query parameter is carried through unchanged.
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const query=await searchParams;
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries(query)){
    if(key==='lang')continue;
    for(const item of Array.isArray(value)?value:[value])if(item!==undefined)params.append(key,item);
  }
  params.set('lang',typeof query.lang==='string'&&query.lang?query.lang:'en');
  permanentRedirect('/forgot-password?'+params.toString());
}
