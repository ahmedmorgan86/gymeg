import data from './guides-data.json';
import {fillVersionsDeep} from './app-versions';
export type GuideTopic=[string,string,[string,string][]];
export type Guide={file:string;ar:string;en:string;audience:string;topics:GuideTopic[]};
export {guideSlugs,privateGuides,publicGuideSlugs} from './guide-visibility.ts';
import {guideSlugs} from './guide-visibility.ts';
// The guide text carries {{MANAGER}} / {{WINDOWS}} tokens instead of numbers: the PDFs are built
// with them filled (scripts/build-manuals.py) and the HTML pages fill them here, from the release
// records, so a page can never quote an older build than the one the download card hands out.
export function findGuide(slug:string):Guide|null{const file=guideSlugs[slug];const guide=(data as Guide[]).find(g=>g.file===file);return guide?fillVersionsDeep(guide):null;}
