'use client';
import {useEffect,useId,useRef,useState} from 'react';

/** Redesign batch 2: "Club Control Room" primitives for the Today screen.
 *  Purple is the hero color, cyan is rationed to the pulse tip and ring
 *  gradient end. Motion is count-up / ring-draw / pulse-draw only, and
 *  every animation collapses under prefers-reduced-motion (CSS also
 *  zeroes the --gx-dur-* tokens). No data logic lives here: callers pass
 *  numbers the workspace already computed, with their scope labels. */

export function ringFraction(value:number,target:number):number{
  if(!Number.isFinite(value)||!Number.isFinite(target)||target<=0)return 0;
  return Math.min(1,Math.max(0,value/target));
}

export function CountUp({value,format}:{value:number;format?:(n:number)=>string}){
  const [shown,setShown]=useState(value);
  const from=useRef(value);
  useEffect(()=>{
    const start=from.current;
    if(start===value||typeof window==='undefined'||window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      from.current=value;setShown(value);return;
    }
    let frame=0;const t0=performance.now(),dur=640;
    const tick=(now:number)=>{
      const p=Math.min(1,(now-t0)/dur),eased=1-Math.pow(1-p,3);
      setShown(start+(value-start)*eased);
      if(p<1)frame=requestAnimationFrame(tick);else from.current=value;
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[value]);
  const text=format?format(shown):String(Math.round(shown));
  return <bdi className="gx-count" dir="ltr">{text}</bdi>;
}

export function GoalRing({value,target,label,detail,ar}:{value:number;target:number;label:string;detail:string;ar:boolean}){
  const fraction=ringFraction(value,target);
  const circumference=2*Math.PI*34;
  const percent=Math.round(fraction*100);
  const gradientId=useId().replace(/[^a-zA-Z0-9]/g,'');
  return <div className="gx-ring-wrap">
    <svg className="gx-ring" viewBox="0 0 84 84" role="img" aria-label={`${label}: ${percent}%`}>
      <defs><linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="var(--gx-purple)"/><stop offset="70%" stopColor="var(--gx-purple-bright)"/><stop offset="100%" stopColor="var(--gx-cyan)"/>
      </linearGradient></defs>
      <circle className="gx-ring-track" cx="42" cy="42" r="34"/>
      <circle className="gx-ring-value" cx="42" cy="42" r="34" stroke={`url(#${gradientId})`}
        strokeDasharray={circumference} strokeDashoffset={circumference*(1-fraction)}/>
    </svg>
    <div className="gx-ring-centre"><strong><CountUp value={percent} format={n=>`${Math.round(n)}%`}/></strong></div>
    <span className="gx-ring-label">{label}</span>
    <small className="gx-ring-detail">{detail}</small>
    <span className="gx-sr">{ar?'من الهدف':'of goal'}</span>
  </div>;
}

/** One gauge of the month strip under the home cards: a small ring with the percentage in the
 *  middle and the label beside it, so the three of them are one line that wraps on a phone and
 *  never needs to fit inside somebody else's card. */
// A ring whose two numbers are unknown shows «—», not 0%: on a lazy packet the visits are not in
// state at all, and 0% read as "nobody came" when the truth was "this screen was not told".
export function MonthGauge({value,target,label,detail,ar}:{value:number|null;target:number|null;label:string;detail:string;ar:boolean}){
  const known=value!==null&&target!==null;
  const fraction=known?ringFraction(value!,target!):0;
  const circumference=2*Math.PI*21;
  const percent=Math.round(fraction*100);
  const gradientId=useId().replace(/[^a-zA-Z0-9]/g,'');
  return <div className="gx-month-gauge">
    <span className="gx-month-ring">
      <svg viewBox="0 0 52 52" role="img" aria-label={known?`${label}: ${percent}%`:`${label}: —`}>
        <defs><linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--gx-purple)"/><stop offset="70%" stopColor="var(--gx-purple-bright)"/><stop offset="100%" stopColor="var(--gx-cyan)"/>
        </linearGradient></defs>
        <circle className="gx-ring-track" cx="26" cy="26" r="21"/>
        <circle className="gx-ring-value" cx="26" cy="26" r="21" stroke={`url(#${gradientId})`}
          strokeDasharray={circumference} strokeDashoffset={circumference*(1-fraction)}/>
      </svg>
      <strong>{known?<CountUp value={percent} format={n=>`${Math.round(n)}%`}/>:<span aria-hidden="true">—</span>}</strong>
    </span>
    <span className="gx-month-text">
      <b>{label}</b>
      <small>{detail}</small>
      <span className="gx-sr">{ar?'من الهدف':'of goal'}</span>
    </span>
  </div>;
}

export function PulseLine(){
  return <svg className="gx-pulse" viewBox="0 0 640 48" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="gx-pulse-grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="var(--gx-purple)"/><stop offset="72%" stopColor="var(--gx-purple-bright)"/><stop offset="100%" stopColor="var(--gx-cyan)"/>
    </linearGradient></defs>
    <path className="gx-pulse-track" d="M0 24 H150 l18-16 22 30 16-22 10 8 H360 l18-16 22 30 16-22 10 8 H640"/>
    <path className="gx-pulse-live" d="M0 24 H150 l18-16 22 30 16-22 10 8 H360 l18-16 22 30 16-22 10 8 H640"/>
  </svg>;
}
