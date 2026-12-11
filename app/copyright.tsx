'use client';
import {useSyncExternalStore} from 'react';
import {usePreference} from './use-preference';
const year=()=>new Date().getFullYear();
const subscribe=(notify:()=>void)=>{const timer=setInterval(notify,60000);return()=>clearInterval(timer);};
export default function Copyright({lang:forced}:{lang?:'ar'|'en'}={}){const current=useSyncExternalStore(subscribe,year,year);const [stored]=usePreference<'ar'|'en'>('gymos.language','ar');const en=(forced??stored)==='en';return <span className="ownership-credit" dir={en?'ltr':'rtl'}>{en?`© ${current} GymEG. All rights reserved.`:`© ${current} GymEG · جميع الحقوق محفوظة`}</span>;}
