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
 // 2. The hero product shot holds still: no pointer tilt, no scroll drift on a glow.
 return()=>{for(const c of cleanups)c();};
}
