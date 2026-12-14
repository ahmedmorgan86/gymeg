"use client";
import {useCallback,useEffect,useSyncExternalStore} from 'react';
function subscribe(callback:()=>void){window.addEventListener('storage',callback);window.addEventListener('gymos-preference',callback);return()=>{window.removeEventListener('storage',callback);window.removeEventListener('gymos-preference',callback);};}
export function usePreference<T extends string>(key:string,initial:T){const value=useSyncExternalStore(subscribe,()=>{try{return localStorage.getItem(key) as T??initial;}catch{return initial;}},()=>initial);useEffect(()=>{if(key!=='gymos.language'||(value!=='ar'&&value!=='en'))return;document.documentElement.lang=value;document.documentElement.dir=value==='ar'?'rtl':'ltr';},[key,value]);const set=useCallback((next:T)=>{localStorage.setItem(key,next);window.dispatchEvent(new Event('gymos-preference'));},[key]);return[value,set] as const;}
/** A raw stored value another part of the page writes without a hook (the per-staff
 *  conversation marks), read with the same signal the preferences use, so a sidebar badge
 *  can follow a conversation that was just opened. */
export function useStoredString(key:string){return useSyncExternalStore(subscribe,()=>{try{return localStorage.getItem(key)??'';}catch{return '';}},()=>'');}
/** Tell every mounted hook that a stored value changed outside usePreference's setter. */
export function notifyPreferenceChange(){try{window.dispatchEvent(new Event('gymos-preference'));}catch{}}
export function useBooleanPreference(key:string){const [value,set]=usePreference<'yes'|'no'>(key,'no');return[value==='yes',(next:boolean)=>set(next?'yes':'no')] as const;}
function subscribeNetwork(callback:()=>void){window.addEventListener('online',callback);window.addEventListener('offline',callback);return()=>{window.removeEventListener('online',callback);window.removeEventListener('offline',callback);};}
export function useNetworkStatus(){return useSyncExternalStore(subscribeNetwork,()=>navigator.onLine,()=>true);}
