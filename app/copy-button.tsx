'use client';
import {useEffect,useRef,useState} from 'react';
// Calm copy control: the label changes to a confirmation for ~1.6s. No layout shift (min width), works in RTL and LTR.
export default function CopyButton({value,label,done,className}:{value:string;label:string;done:string;className?:string}){
 const [copied,setCopied]=useState(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 async function copy(){
  try{await navigator.clipboard.writeText(value);}
  catch{const area=document.createElement('textarea');area.value=value;area.setAttribute('readonly','');area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();try{document.execCommand('copy');}catch{}area.remove();}
  setCopied(true);if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),1600);
 }
 return <button type="button" className={'copy-button '+(className??'quiet')} data-copied={copied?'true':'false'} onClick={()=>void copy()} aria-label={label} style={{minWidth:'4.5rem',padding:'2px 10px',marginInlineStart:8,transition:'background-color .18s ease,color .18s ease'}}><span aria-live="polite">{copied?done:label}</span></button>;
}
