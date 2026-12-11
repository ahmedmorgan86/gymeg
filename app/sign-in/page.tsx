import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {redirectAuthFlow} from '../lib/auth-flow-origin';
import {getChatGPTUser} from '../chatgpt-auth';
import Login from './login';
const oauthErrors=new Set(['google_failed','google_unavailable','email_not_confirmed','confirmation','confirmation_same_browser']);
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const query=await searchParams;
 // A browser that already holds a session never sees the form: opening /sign-in
 // used to look like a lost session even though the cookie was valid.
 if(!query.error&&await getChatGPTUser())redirect(query.lang==='en'?'/clubs?lang=en':'/clubs');if(query.register==='1'){const origin=redirectAuthFlow((await headers()).get('host'));if(origin)redirect(origin+'/sign-in?register=1');}const error=typeof query.error==='string'&&oauthErrors.has(query.error)?query.error:'';const initialLang=query.lang==='en'?'en' as const:undefined;return <Login initialSignup={query.register==='1'} initialError={error} initialLang={initialLang}/>;}
