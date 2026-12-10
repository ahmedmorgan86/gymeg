import {notFound} from 'next/navigation';
import {requireChatGPTUser} from '../chatgpt-auth';
import {commercialEnabled,commercialDirectory} from '../lib/commercial';
import {platformPaymobKeys} from '../lib/platform-paymob';
import CommercialPanel from '../commercial-panel';
export const dynamic='force-dynamic';
export default async function Clubs(){const user=await requireChatGPTUser('/clubs');if(!commercialEnabled())notFound();const paymobAvailable=Boolean(platformPaymobKeys());return <CommercialPanel initialData={await commercialDirectory(user)} paymobAvailable={paymobAvailable} billingPhone={paymobAvailable?user.billingPhone:undefined}/>;}
