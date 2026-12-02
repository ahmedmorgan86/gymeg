'use client';
import {useEffect,useRef} from 'react';
import {requestNotificationPermission} from './lib/platform-alerts';

const ANDROID_APP=/GymEG(?:Members|Manager|Support)Android/i;
const RETRY_MS=60_000,REFRESH_MS=30*60_000;

/** Registers this device (Android app or browser) for push on its own: asks for notification permission, uploads the FCM token,
 * and repeats on app resume so a refreshed token or an answered permission prompt is picked up. No button needed. */
export function useAutoPushRegistration(branch?:string,audience?:'support',enabled=true,onResult?:(result:{pushUnavailable?:boolean})=>void){
 const report=useRef(onResult);useEffect(()=>{report.current=onResult;});
 useEffect(()=>{
  if(!enabled||typeof window==='undefined')return;
  const android=ANDROID_APP.test(navigator.userAgent);
  // Browsers: never retry a prompt the user already answered; the OS or browser block is respected silently.
  if(!android&&(!('Notification'in window)||Notification.permission==='denied'))return;
  let stopped=false,running=false,last=0,registered=false;
  const run=async()=>{
   if(stopped||running||document.visibilityState==='hidden')return;
   if(Date.now()-last<(registered?REFRESH_MS:RETRY_MS))return;
   running=true;last=Date.now();
   try{const result=await requestNotificationPermission(branch,audience);registered=result.remote===true;report.current?.({pushUnavailable:result.pushUnavailable===true});}catch{registered=false;}finally{running=false;}
  };
  void run();
  const onVisible=()=>{void run();};
  document.addEventListener('visibilitychange',onVisible);
  const timer=window.setInterval(()=>{void run();},RETRY_MS);
  return()=>{stopped=true;document.removeEventListener('visibilitychange',onVisible);window.clearInterval(timer);};
 },[branch,audience,enabled]);
}

export default function AutoPushRegistration({branch,audience}:{branch?:string;audience?:'support'}){useAutoPushRegistration(branch,audience);return null;}
