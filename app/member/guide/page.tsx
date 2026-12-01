import type {Metadata} from 'next';
import GuideView from '../../guides/guide-view';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'GymEG Members Guide | دليل الأعضاء'};
export default async function Page({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams;
 return <GuideView slug="members" en={lang==='en'}/>;
}
