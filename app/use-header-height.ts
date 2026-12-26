'use client';
import {useEffect} from 'react';

/**
 * The landing header is not one height: it measures 182px at 320, 130 at 390, 78 at 479-520 and 90
 * from 1112 up, because the brand, the language switch and the CTA wrap differently at each width.
 * Anchors used to be pinned with fixed scroll-margin numbers in media queries, so the gap under the
 * header was 60px at 390 and -44px at 479 (26 December 2026). One variable replaces the numbers:
 * --header-h is the header's own height plus the 8px of air the design asks for, measured again
 * whenever the header can change size - after load, on resize, on rotation, on scroll (it shrinks)
 * and through a ResizeObserver on the header itself.
 */
export function useHeaderHeight(){
  useEffect(()=>{
    let frame=0;
    const headerOf=()=>document.querySelector<HTMLElement>('header')??document.querySelector<HTMLElement>('[class*="header"]');
    const measure=()=>{
      frame=0;
      const header=headerOf();
      if(!header)return;
      const height=Math.ceil(header.getBoundingClientRect().height);
      if(height>0)document.documentElement.style.setProperty('--header-h',Math.ceil(height+8)+'px');
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    measure();
    window.addEventListener('resize',schedule);
    window.addEventListener('orientationchange',schedule);
    window.addEventListener('scroll',schedule,{passive:true});
    const header=headerOf();
    const observer=header&&typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):null;
    if(header&&observer)observer.observe(header);
    if(document.fonts&&typeof document.fonts.ready?.then==='function')void document.fonts.ready.then(schedule);
    return()=>{
      window.removeEventListener('resize',schedule);
      window.removeEventListener('orientationchange',schedule);
      window.removeEventListener('scroll',schedule);
      observer?.disconnect();
      if(frame)cancelAnimationFrame(frame);
    };
  },[]);
}
