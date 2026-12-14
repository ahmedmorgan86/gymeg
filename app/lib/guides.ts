import data from './guides-data.json';
export type GuideTopic=[string,string,[string,string][]];
export type Guide={file:string;ar:string;en:string;audience:string;topics:GuideTopic[]};
export {guideSlugs,privateGuides,publicGuideSlugs} from './guide-visibility.ts';
import {guideSlugs} from './guide-visibility.ts';
export function findGuide(slug:string):Guide|null{const file=guideSlugs[slug];return file?((data as Guide[]).find(g=>g.file===file)??null):null;}
