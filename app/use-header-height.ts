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
 *
 * The console draws a loading shell before its top bar, so on 26 December one session had the
 * variable empty for the whole visit while another measured 68px on the same build: the single
 * measurement ran before `.topbar` existed, found nothing, and the only thing that could have
 * retried was a scroll the session never made. It now watches for the header instead of hoping for
 * a scroll, and stops watching after a bounded number of mutations.
 */
export function useHeaderHeight(){
  useEffect(()=>{
    let frame=0,tries=0,watcher:MutationObserver|null=null,resize:ResizeObserver|null=null,observed:HTMLElement|null=null;
    // The console's bar is `.topbar`; the public site's is the page's own <header>. A [class*=header]
    // fallback is deliberately absent: it matches `.header-menu`, a 34px control inside the bar.
    const headerOf=()=>document.querySelector<HTMLElement>('.topbar')??document.querySelector<HTMLElement>('header');
    const measure=()=>{
      frame=0;
      const header=headerOf();
      if(!header)return;
      const height=Math.ceil(header.getBoundingClientRect().height);
      if(height>0)document.documentElement.style.setProperty('--header-h',Math.ceil(height+8)+'px');
      if(header!==observed&&typeof ResizeObserver!=='undefined'){
        observed=header;
        resize?.disconnect();
        resize=new ResizeObserver(()=>schedule());
        resize.observe(header);
      }
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    measure();
    if(!observed&&typeof MutationObserver!=='undefined'&&document.body){
      watcher=new MutationObserver(()=>{
        tries+=1;
        if(headerOf()){watcher?.disconnect();watcher=null;schedule();return;}
        if(tries>=60){watcher?.disconnect();watcher=null;}
      });
      watcher.observe(document.body,{childList:true,subtree:true});
    }
    window.addEventListener('resize',schedule);
    window.addEventListener('orientationchange',schedule);
    window.addEventListener('scroll',schedule,{passive:true});
    if(document.fonts&&typeof document.fonts.ready?.then==='function')void document.fonts.ready.then(schedule);
    return()=>{
      window.removeEventListener('resize',schedule);
      window.removeEventListener('orientationchange',schedule);
      window.removeEventListener('scroll',schedule);
      watcher?.disconnect();
      resize?.disconnect();
      if(frame)cancelAnimationFrame(frame);
    };
  },[]);
}
