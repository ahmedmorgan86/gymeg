import {redirect,notFound} from 'next/navigation';
import {authState} from '../chatgpt-auth';
import ServiceDown from '../service-down';
import {commercialEnabled,commercialDirectory} from '../lib/commercial';
import CommercialPanel from '../commercial-panel';
import {platformAuthority} from '../lib/platform-authority';
export const metadata={title:'GymEG Support',robots:{index:false,follow:false},manifest:'/support.webmanifest',appleWebApp:{capable:true,title:'GymEG Support',statusBarStyle:'default' as const},icons:{icon:'/icons/support-192.png?v=20261029-gymeg',apple:'/icons/support-180.png?v=20261029-gymeg'}};
export const dynamic='force-dynamic';
export default async function Platform(){const {user,outage}=await authState();if(outage)return <ServiceDown/>;if(!user)redirect('/support-login');if(!commercialEnabled()||!(await platformAuthority(user)))notFound();return <><CommercialPanel platform initialData={await commercialDirectory(user,true)}/></>;}
