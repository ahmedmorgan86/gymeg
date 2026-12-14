import type {MetadataRoute} from 'next';
import {indexingAllowed,publicPaths,siteOrigin,publicContentUpdated} from './lib/seo.ts';
import {aeoPages} from './lib/aeo-pages.ts';
import {publicGuideSlugs} from './lib/guide-visibility.ts';
// Each public page declares its Arabic/English pair; the features page has its own pair.
const languagePair:Record<string,[string,string]>={'/':['/','/en/about'],'/en/about':['/','/en/about'],'/features':['/features','/en/features'],'/en/features':['/features','/en/features'],'/pricing':['/pricing','/en/pricing'],'/en/pricing':['/pricing','/en/pricing'],'/demo':['/demo','/demo?lang=en'],'/terms':['/terms','/en/terms'],'/en/terms':['/terms','/en/terms'],'/privacy':['/privacy','/en/privacy'],'/en/privacy':['/privacy','/en/privacy']};
export default function sitemap():MetadataRoute.Sitemap{
  if(!indexingAllowed())return[];
  const origin=siteOrigin();
  const pages=publicPaths.map(path=>{const pair=languagePair[path];return {url:origin+path,lastModified:publicContentUpdated,...(pair?{alternates:{languages:{ar:origin+pair[0],en:origin+pair[1]}}}:{})};});
  // The answer pages and the two comparisons exist in both languages, so each pair is listed once
  // with the other language as its alternate.
  const answers=aeoPages.flatMap(page=>{
    const ar=origin+page.slug,en=origin+'/en'+page.slug;
    const alternates={languages:{ar,en,'x-default':ar}};
    return [{url:ar,lastModified:publicContentUpdated,alternates},{url:en,lastModified:publicContentUpdated,alternates}];
  });
  // The public guides are real content a gym owner searches for, so each one is listed in both
  // languages with the other language as its alternate. The owner and support guides stay out.
  const guides=publicGuideSlugs.flatMap(slug=>{
    const ar=origin+'/guides/'+slug,en=ar+'?lang=en',alternates={languages:{ar,en,'x-default':ar}};
    return [{url:ar,lastModified:publicContentUpdated,alternates},{url:en,lastModified:publicContentUpdated,alternates}];
  });
  return [...pages,...answers,...guides];
}
