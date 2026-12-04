import {gsap} from 'gsap';
export function runPublicFx(){
 const cleanups:(()=>void)[]=[];
 const main=document.querySelector('main');
 if(!main)return()=>{};
 // 1. Headline: words rise in one after another.
 const h1=main.querySelector('h1');
 if(h1&&h1.childNodes.length===1&&h1.firstChild?.nodeType===3){
  const original=h1.textContent||'';
  h1.textContent='';
  const words=original.split(/\s+/).filter(Boolean).map((word,i,all)=>{const s=document.createElement('span');s.textContent=word;s.style.display='inline-block';h1.append(s);if(i<all.length-1)h1.append(' ');return s;});
  const tween=gsap.from(words,{yPercent:55,opacity:0,duration:.7,ease:'power3.out',stagger:.07,clearProps:'all'});
  cleanups.push(()=>{tween.kill();h1.textContent=original;});
 }
 // 2. Home hero: the product window follows the pointer a little, the glow drifts on scroll.
 const visual=main.querySelector<HTMLElement>('[class*="productVisual"]');
 if(visual){
  const rx=gsap.quickTo(visual,'rotationX',{duration:.8,ease:'power3.out'});
  const ry=gsap.quickTo(visual,'rotationY',{duration:.8,ease:'power3.out'});
  gsap.set(visual,{transformPerspective:1500});
  const move=(e:PointerEvent)=>{const r=visual.getBoundingClientRect();if(e.clientY<r.top-80||e.clientY>r.bottom+80)return;rx(((e.clientY-(r.top+r.height/2))/r.height)*-3);ry(((e.clientX-(r.left+r.width/2))/r.width)*3);};
  addEventListener('pointermove',move,{passive:true});
  cleanups.push(()=>{removeEventListener('pointermove',move);gsap.set(visual,{clearProps:'transform'});});
 }
 const glow=main.querySelector<HTMLElement>('[class*="heroGlow"]');
 if(glow){
  const gy=gsap.quickTo(glow,'y',{duration:.6,ease:'power2.out'});
  let queued=false;const sc=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;gy(Math.min(scrollY,900)*.18);});};
  addEventListener('scroll',sc,{passive:true});
  cleanups.push(()=>{removeEventListener('scroll',sc);gsap.set(glow,{clearProps:'transform'});});
 }
 return()=>{for(const c of cleanups)c();};
}
