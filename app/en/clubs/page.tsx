import {permanentRedirect} from 'next/navigation';

// Same reason as /en/sign-in: /clubs exists, /en/clubs was a 404 while every neighbouring English
// page (/en/pricing, /en/faq, /en/about) is real.
//
// The rules are the same two: a permanent alias (308), and an explicit ?lang= wins over the /en
// path - /en/clubs?lang=ar arrives in Arabic. Other query parameters are carried through, and
// reading searchParams is what makes the route dynamic, so no dynamic export is needed.
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const query=await searchParams;
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries(query)){
    if(key==='lang')continue;
    for(const item of Array.isArray(value)?value:[value])if(item!==undefined)params.append(key,item);
  }
  params.set('lang',typeof query.lang==='string'&&query.lang?query.lang:'en');
  permanentRedirect('/clubs?'+params.toString());
}
