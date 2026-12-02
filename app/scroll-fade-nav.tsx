'use client';
import {useEffect,useRef,type ReactNode} from 'react';

/** A horizontally scrolling nav that tells the user when more items sit off-screen: an edge fade on the side that has more, kept in sync on scroll and resize. Behaviour of the items is unchanged. */
export default function ScrollFadeNav({className,label,children}:{className?:string;label:string;children:ReactNode}){
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{
  const nav=ref.current;if(!nav)return;
  const update=()=>{
   const max=nav.scrollWidth-nav.clientWidth;
   if(max<=2){nav.dataset.more='none';return;}
   const x=Math.abs(nav.scrollLeft);
   nav.dataset.more=x<=2?'end':x>=max-2?'start':'both';
   nav.dataset.rtl=getComputedStyle(nav).direction==='rtl'?'1':'0';
  };
  update();
  nav.addEventListener('scroll',update,{passive:true});
  window.addEventListener('resize',update);
  const timer=window.setTimeout(update,300);
  return()=>{nav.removeEventListener('scroll',update);window.removeEventListener('resize',update);window.clearTimeout(timer);};
 },[]);
 return <nav ref={ref} className={className} aria-label={label} data-scroll-hint="1">{children}</nav>;
}
