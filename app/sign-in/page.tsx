import type {Metadata} from 'next';
import {LANG_COOKIE,resolveLang} from '../lib/lang-cookie';

// Without this the page inherits the root metadata: an English title on an Arabic screen, and the
// English description in the link preview - which is what a customer sees when a sign-in link is
// pasted into WhatsApp. The language is the same query parameter the page itself reads.
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}):Promise<Metadata>{
  const query=await searchParams;const en=resolveLang(query.lang,(await cookies()).get(LANG_COOKIE)?.value)==='en';
  return {
    title:en?'Sign in — GymEG':'تسجيل الدخول — GymEG',
    description:en?'Sign in to your club on GymEG: memberships, attendance, collections and WhatsApp reminders in one place.':'ادخل على ناديك في GymEG: عضويات وحضور وتحصيل وتذكيرات واتساب في مكان واحد.',
    robots:{index:false,follow:false},
  };
}

import {cookies,headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {redirectAuthFlow} from '../lib/auth-flow-origin';
import {authState} from '../chatgpt-auth';
import Login from './login';
import SignInPaths from './paths';
const oauthErrors=new Set(['google_failed','google_unavailable','email_not_confirmed','confirmation','confirmation_same_browser']);
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const query=await searchParams;
 // A browser that already holds a session never sees the form: opening /sign-in
 // used to look like a lost session even though the cookie was valid.
 if(!query.error&&(await authState()).user)redirect(query.lang==='en'?'/clubs?lang=en':'/clubs');if(query.register==='1'){const origin=redirectAuthFlow((await headers()).get('host'));if(origin)redirect(origin+'/sign-in?register=1');}const error=typeof query.error==='string'&&oauthErrors.has(query.error)?query.error:'';const initialLang=resolveLang(query.lang,(await cookies()).get(LANG_COOKIE)?.value);// The owner's kit opens this page as a chooser (member / owner, manager or staff / new club);
 // the form is the second step, reached from a card. A deep link that already says which form
 // it wants (?register=1, ?path=staff, or an OAuth error) skips the chooser, so every link the
 // site already publishes lands exactly where it did before.
 const path=typeof query.path==='string'?query.path:'';
 if(!path&&query.register!=='1'&&!error)return <SignInPaths lang={initialLang}/>;
 return <Login initialSignup={query.register==='1'} initialError={error} initialLang={initialLang}/>;}
