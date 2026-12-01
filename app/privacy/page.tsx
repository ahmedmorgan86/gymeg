import type {Metadata} from 'next';
import LegalPage from '../legal-page';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'GymEG — Privacy Policy | سياسة الخصوصية',description:'سياسة خصوصية GymEG: ما البيانات التي نجمعها وكيف نحميها ومتى نحذفها. GymEG privacy policy.',alternates:{canonical:'/privacy'},robots:{index:true,follow:true}};

export default async function PrivacyPage({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const {lang}=await searchParams;
 return <LegalPage kind="privacy" en={lang==='en'}/>;
}
