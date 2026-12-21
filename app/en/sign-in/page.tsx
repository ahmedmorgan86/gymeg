import {permanentRedirect} from 'next/navigation';

// The English sign-in is served by /sign-in?lang=en, and every other English page lives under /en
// (pricing, faq, about, features). A link built on that pattern landed on a 404 at the one page
// where a customer is trying to get in.
//
// Two rules, so the next person does not have to guess:
//   1. This is a permanent alias, so it is a 308, not a 307.
//   2. An explicit ?lang= wins over the /en path: /en/sign-in?lang=ar arrives in Arabic, because the
//      visitor said so and the path only says what the default should be. With no ?lang= the path
//      decides, which is English here. Every other query parameter is carried through unchanged.
// Reading searchParams makes this route dynamic on its own, so no dynamic export is needed.
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const query=await searchParams;
  const params=new URLSearchParams();
  for(const [key,value] of Object.entries(query)){
    if(key==='lang')continue;
    for(const item of Array.isArray(value)?value:[value])if(item!==undefined)params.append(key,item);
  }
  params.set('lang',typeof query.lang==='string'&&query.lang?query.lang:'en');
  permanentRedirect('/sign-in?'+params.toString());
}
