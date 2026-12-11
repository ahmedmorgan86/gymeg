'use client';
import {useEffect,useRef,useState} from 'react';

/**
 * A number that counts up once, when it first appears. Motion here is polish, so it
 * obeys three rules: it is short (under 300ms), it is skipped entirely for anyone who
 * asked for reduced motion, and it only runs on the first value — a poll that changes
 * the number later snaps to it instead of re-animating, because a value the member is
 * reading should never be moving underneath them.
 */
export default function CountUp({value,className,duration=260,format}:{value:number;className?:string;duration?:number;format?:(n:number)=>string}){
  const [shown,setShown]=useState(value);
  const started=useRef(false);
  useEffect(()=>{
    const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(started.current||reduced||!Number.isFinite(value)||value===0){started.current=true;setShown(value);return;}
    started.current=true;
    const from=0,start=performance.now();
    let frame=0;
    const step=(now:number)=>{
      // The first frame can arrive with a timestamp slightly before the start we
      // recorded, which made the eased value negative and flashed a negative balance.
      const p=Math.min(1,Math.max(0,(now-start)/duration));
      const eased=1-Math.pow(1-p,3);
      setShown(Math.round(from+(value-from)*eased));
      if(p<1)frame=requestAnimationFrame(step);
    };
    frame=requestAnimationFrame(step);
    return()=>cancelAnimationFrame(frame);
  },[value,duration]);
  return <span className={className}>{format?format(shown):shown}</span>;
}
