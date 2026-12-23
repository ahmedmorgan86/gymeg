import type {MetadataRoute} from 'next';
import {indexingAllowed,publicPaths,siteOrigin,publicContentUpdated} from './lib/seo.ts';
import {aeoPages} from './lib/aeo-pages.ts';
import {publicGuideSlugs} from './lib/guide-visibility.ts';
import {aeoOwner,guideOwner,lastModifiedForPage,ownerDates} from './lib/content-dates.ts';
// Each public page declares its Arabic/English pair; the features page has its own pair.
const languagePair:Record<string,[string,string]>={'/':['/','/en'],'/en':['/','/en'],'/about':['/about','/en/about'],'/en/about':['/about','/en/about'],'/features':['/features','/en/features'],'/en/features':['/features','/en/features'],'/pricing':['/pricing','/en/pricing'],'/en/pricing':['/pricing','/en/pricing'],'/downloads':['/downloads','/en/downloads'],'/en/downloads':['/downloads','/en/downloads'],'/demo':['/demo','/demo?lang=en'],'/terms':['/terms','/en/terms'],'/en/terms':['/terms','/en/terms'],'/privacy':['/privacy','/en/privacy'],'/en/privacy':['/privacy','/en/privacy']};
export default function sitemap():MetadataRoute.Sitemap{
  if(!indexingAllowed())return[];
  const origin=siteOrigin();
  const pages=publicPaths.map(path=>{const pair=languagePair[path];return {url:origin+path,lastModified:lastModifiedForPage(path,publicContentUpdated),...(pair?{alternates:{languages:{ar:origin+pair[0],en:origin+pair[1]}}}:{})};});
  // The answer pages and the two comparisons exist in both languages, so each pair is listed once
  // with the other language as its alternate.
  const answers=aeoPages.flatMap(page=>{
    const ar=origin+page.slug,en=origin+'/en'+page.slug;
    const alternates={languages:{ar,en,'x-default':ar}};
    return [{url:ar,lastModified:ownerDates[aeoOwner]??publicContentUpdated,alternates},{url:en,lastModified:ownerDates[aeoOwner]??publicContentUpdated,alternates}];
  });
  // The public guides are real content a gym owner searches for, so each one is listed in both
  // languages with the other language as its alternate. The owner and support guides stay out.
  const guides=publicGuideSlugs.flatMap(slug=>{
    const ar=origin+'/guides/'+slug,en=ar+'?lang=en',alternates={languages:{ar,en,'x-default':ar}};
    return [{url:ar,lastModified:ownerDates[guideOwner]??publicContentUpdated,alternates},{url:en,lastModified:ownerDates[guideOwner]??publicContentUpdated,alternates}];
  });
  // The Windows install page is help content a user looks for at the moment Windows warns them,
  // and it exists in both languages on one route, so it is listed once per language with the
  // other as its alternate.
  const install=origin+'/windows-install',installEn=install+'?lang=en';
  const installAlternates={languages:{ar:install,en:installEn,'x-default':install}};
  const installPages=[{url:install,lastModified:publicContentUpdated,alternates:installAlternates},{url:installEn,lastModified:publicContentUpdated,alternates:installAlternates}];
  return [...pages,...answers,...guides,...installPages];
}
