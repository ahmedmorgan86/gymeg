import type {Metadata} from 'next';
import {LANG_COOKIE,resolveLang} from '../lib/lang-cookie';

// Arabic is the default for a visitor who types the URL cold, which is the right default for this
// market; a visitor who came from the English sign-in carries ?lang=en and stays in English. Same
// pattern as /sign-in and /clubs, so the root English title no longer leaks onto this page.
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}):Promise<Metadata>{
  const query=await searchParams;const en=resolveLang(query.lang,(await cookies()).get(LANG_COOKIE)?.value)==='en';
  return {
    title:en?'Forgot your password — GymEG':'نسيت كلمة المرور — GymEG',
    description:en?'Reset your GymEG password by email and get back into your club.':'استعيد كلمة مرور GymEG بالإيميل وارجع لناديك.',
    robots:{index:false,follow:false},
  };
}

import {cookies,headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {redirectAuthFlow} from '../lib/auth-flow-origin';
import PasswordForm from '../password-form';
export default async function ForgotPassword(){const origin=redirectAuthFlow((await headers()).get('host'));if(origin)redirect(origin+'/forgot-password');return <PasswordForm/>;}
