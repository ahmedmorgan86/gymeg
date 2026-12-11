import type {MetadataRoute} from 'next';
import {indexingAllowed,publicPaths,siteOrigin,publicContentUpdated} from './lib/seo.ts';
// Each public page declares its Arabic/English pair; the features page has its own pair.
const languagePair:Record<string,[string,string]>={'/':['/','/en/about'],'/en/about':['/','/en/about'],'/features':['/features','/en/features'],'/en/features':['/features','/en/features'],'/pricing':['/pricing','/en/pricing'],'/en/pricing':['/pricing','/en/pricing'],'/demo':['/demo','/demo?lang=en'],'/terms':['/terms','/terms?lang=en'],'/privacy':['/privacy','/privacy?lang=en']};
export default function sitemap():MetadataRoute.Sitemap{if(!indexingAllowed())return[];const origin=siteOrigin();return publicPaths.map(path=>{const pair=languagePair[path];return {url:origin+path,lastModified:publicContentUpdated,...(pair?{alternates:{languages:{ar:origin+pair[0],en:origin+pair[1]}}}:{})};});}
