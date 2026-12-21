import {workspaceRequested} from './lib/navigation';
import {redirect} from 'next/navigation';
import {cookies} from 'next/headers';
import {commercialEnabled,commercialContext} from './lib/commercial';
import {CommercialError} from './lib/licensing';
import Workspace from "./workspace-lazy";
import {authState} from "./chatgpt-auth";
import ServiceDown from "./service-down";
import PublicSite from "./public-site";
import {publishedPlans} from './lib/public-plans';
import {publicMetadata,siteOrigin} from './lib/seo';
type HomeProps={searchParams:Promise<Record<string,string|string[]|undefined>>};
export async function generateMetadata({searchParams}:HomeProps){if(workspaceRequested(await searchParams)&&(await authState()).user)return{robots:{index:false,follow:false},other:{'gymos-offline-shell':'1'}};const meta=publicMetadata();return{...meta,alternates:{...meta.alternates,canonical:siteOrigin()+'/'}};}
export const dynamic="force-dynamic";
export default async function Home({searchParams}:HomeProps){
  // The landing shows the published plan catalogue beside its questions, so a price edit
  // reaches the home page on the next request instead of waiting for a copy change.
  if(!workspaceRequested(await searchParams))return <PublicSite en={false} plans={await publishedPlans()}/>;
  const {user,outage}=await authState();
  if(outage)return <ServiceDown/>;
  if(!user)redirect('/sign-in');
  if(commercialEnabled()){
    try{
      await commercialContext(user,(await cookies()).get('gymos-space')?.value,(await cookies()).get('gymos-support')?.value);
    }catch(error){
      if(error instanceof CommercialError&&['chooseClub','supportExpired','trialExpired','forbidden','notFound'].includes(error.code))redirect('/clubs');
      throw error;
    }
  }
  return <Workspace/>;
}
