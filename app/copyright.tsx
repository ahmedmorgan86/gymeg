'use client';
import {useSyncExternalStore} from 'react';
import {usePreference} from './use-preference';
const year=()=>new Date().getFullYear();
const subscribe=(notify:()=>void)=>{const timer=setInterval(notify,60000);return()=>clearInterval(timer);};
export default function Copyright(){const current=useSyncExternalStore(subscribe,year,year);const [lang]=usePreference<'ar'|'en'>('gymos.language','ar');const en=lang==='en';return <span className="ownership-credit" dir={en?'ltr':'rtl'}>{en?`© ${current} GymEG. All rights reserved.`:`© ${current} GymEG · جميع الحقوق محفوظة`}</span>;}
