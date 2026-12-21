import type {Metadata} from 'next';

// Same pattern: Arabic by default, English when the link carries ?lang=en.
export async function generateMetadata({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}):Promise<Metadata>{
  const query=await searchParams;const en=query.lang==='en';
  return {
    title:en?'Choose a new password — GymEG':'كلمة مرور جديدة — GymEG',
    description:en?'Choose a new password for your GymEG account.':'اختار كلمة مرور جديدة لحسابك في GymEG.',
    robots:{index:false,follow:false},
  };
}

import PasswordForm from '../password-form';
export default function ResetPassword(){return <PasswordForm reset/>;}
