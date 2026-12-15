import {redirect,notFound} from 'next/navigation';
import {authState} from '../../chatgpt-auth';
import ServiceDown from '../../service-down';
import {platformAuthority} from '../../lib/platform-authority';
import SalesPanel from '../../sales-panel';
export const metadata={title:'GymEG Sales desk',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function SalesDesk(){
  const {user,outage}=await authState();
  // An auth server that cannot answer is not a sign-out: the page says the service is down
  // instead of bouncing a signed-in operator to the sign-in screen.
  if(outage)return <ServiceDown/>;
  if(!user)redirect('/support-login');
  if(!(await platformAuthority(user)))notFound();
  return <SalesPanel/>;
}
