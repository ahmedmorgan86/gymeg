import data from './guides-data.json';
export type GuideTopic=[string,string,[string,string][]];
export type Guide={file:string;ar:string;en:string;audience:string;topics:GuideTopic[]};
export const guideSlugs:Record<string,string>={manager:'GymEG_Club_Manager_AR_EN.pdf',members:'GymEG_Members_Mobile_AR_EN.pdf',employees:'GymEG_Employees_AR_EN.pdf',windows:'GymEG_Windows_Desktop_AR_EN.pdf','platform-owner':'GymEG_Platform_Owner_AR_EN.pdf',support:'GymEG_Support_Mobile_AR_EN.pdf'};
export const privateGuides=new Set(['platform-owner','support']);
export function findGuide(slug:string):Guide|null{const file=guideSlugs[slug];return file?((data as Guide[]).find(g=>g.file===file)??null):null;}
