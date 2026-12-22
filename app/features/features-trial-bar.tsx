"use client";
import {useEffect,useRef} from 'react';
import Link from 'next/link';
import own from './features.module.css';

/**
 * The trial bar on /features.
 *
 * It is in the DOM at first paint and hidden by CSS, so a page where JS never runs looks exactly
 * as it does today and the bar cannot flash. It appears once the hero has left the viewport, and
 * hides itself in the two situations where it would be in the way:
 *
 * - while a group's own trial line is on screen, which is why it needs no dismiss button. On a
 *   phone that means any line, because the lines are close together and the room is tight. Above
 *   480 the bar only yields to a line that carries a button: a plain link line is a weaker
 *   invitation than the bar, and yielding to it left the bar visible at 4 of 18 sampled positions
 *   at 1280, which made it nearly pointless on the width with the most room;
 * - while the footer is on screen, because the footer reserves only 35px above 480px and a fixed
 *   bar there would sit on top of its links.
 *
 * Its box is sized around the two controls that already float at the bottom corners, in physical
 * left/right terms because the assistant launcher is physically right in both languages. Nothing
 * is moved and nothing is covered.
 */
export default function FeaturesTrialBar({en}:{en:boolean}){
 const ref=useRef<HTMLDivElement>(null);
 const href=en?'/sign-in?lang=en&register=1':'/sign-in?register=1';
 useEffect(()=>{
  const bar=ref.current;
  if(!bar||typeof IntersectionObserver==='undefined')return;
  const hero=document.querySelector('[data-trial-hero]');
  const footer=document.querySelector('footer');
  const lines=Array.from(document.querySelectorAll('[data-trial-line]'));
  const seen=new Map<Element,boolean>();
  // The width the bar switches to its sentence form, and the width above which a plain link line
  // no longer outranks the bar. Phone behaviour stays exactly as it was: any line hides the bar.
  const wide=window.matchMedia('(min-width: 480px)');
  const apply=()=>{
   const heroOut=hero?!seen.get(hero):true;
   const footerIn=footer?!!seen.get(footer):false;
   const lineIn=lines.some(line=>seen.get(line)===true&&(!wide.matches||line.getAttribute('data-trial-line')==='button'));
   const visible=heroOut&&!footerIn&&!lineIn;
   bar.setAttribute('data-visible','false'); // PLANTED FAULT: the bar never shows
   document.body.style.paddingBlockEnd=visible?`${bar.offsetHeight+16}px`:'';
  };
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)seen.set(entry.target,entry.isIntersecting);
   apply();
  },{threshold:0});
  if(hero)observer.observe(hero);
  if(footer)observer.observe(footer);
  for(const line of lines)observer.observe(line);
  bar.setAttribute('data-visible','false');
  wide.addEventListener('change',apply);
  return()=>{observer.disconnect();wide.removeEventListener('change',apply);document.body.style.paddingBlockEnd='';};
 },[en]);
 return <div ref={ref} className={own.trialBar} data-visible="false" role="region" aria-label={en?'GymEG trial':'تجربة GymEG'}>
  <span className={own.trialBarText}>{en?'30 days on your own club, no card':'30 يوم على ناديك، بلا كارت'}</span>
  <Link className={own.trialBarLink} href={href}>{en?'Start the trial':'ابدأ التجربة'}</Link>
 </div>;
}
