import {redirect,notFound} from 'next/navigation';
import {getChatGPTUser} from '../../chatgpt-auth';
import {platformAuthority} from '../../lib/platform-authority';
import SalesPanel from '../../sales-panel';
export const metadata={title:'GymEG Sales desk',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function SalesDesk(){
  const user=await getChatGPTUser();
  if(!user)redirect('/support-login');
  if(!(await platformAuthority(user)))notFound();
  return <SalesPanel/>;
}
