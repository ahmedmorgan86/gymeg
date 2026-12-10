"use client";
import {useId,useRef,useState} from 'react';

export const PIN_LENGTH=6;

const toAsciiDigits=(raw:string)=>raw
 .replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660))
 .replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0))
 .replace(/[^0-9]/g,'');

export default function PinBoxes({ar,label,autoComplete,disabled,onChange}:{ar:boolean;label:string;autoComplete?:string;disabled?:boolean;onChange:(value:string)=>void}){
 const labelId=useId();
 const [digits,setDigits]=useState<string[]>(()=>Array(PIN_LENGTH).fill(''));
 const boxes=useRef<Array<HTMLInputElement|null>>([]);
 const emit=(next:string[])=>{setDigits(next);onChange(next.join(''));};
 const focusBox=(index:number)=>{const box=boxes.current[Math.max(0,Math.min(PIN_LENGTH-1,index))];if(box){box.focus();box.select();}};
 const write=(start:number,raw:string)=>{
  const clean=toAsciiDigits(raw);
  const next=[...digits];
  if(!clean){next[start]='';emit(next);return;}
  for(let i=0;i<clean.length&&start+i<PIN_LENGTH;i++)next[start+i]=clean[i];
  emit(next);
  focusBox(start+clean.length);
 };
 return <div className="pin-boxes" role="group" aria-labelledby={labelId}>
  <span id={labelId} className="pin-boxes-label">{label}</span>
  <div className="pin-boxes-row" dir="ltr">
   {digits.map((digit,index)=><input key={index} ref={box=>{boxes.current[index]=box;}} className="pin-box" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={1} autoComplete={index===0?autoComplete:'off'} disabled={disabled} value={digit} aria-label={ar?`الخانة ${index+1} من ${PIN_LENGTH}`:`Digit ${index+1} of ${PIN_LENGTH}`} onChange={event=>write(index,event.target.value)} onPaste={event=>{event.preventDefault();write(index,event.clipboardData.getData('text'));}} onFocus={event=>event.currentTarget.select()} onKeyDown={event=>{
    if(event.key==='Backspace'){event.preventDefault();const next=[...digits];if(next[index]){next[index]='';emit(next);focusBox(index);}else{next[Math.max(0,index-1)]='';emit(next);focusBox(index-1);}return;}
    if(event.key==='ArrowLeft'){event.preventDefault();focusBox(index-1);return;}
    if(event.key==='ArrowRight'){event.preventDefault();focusBox(index+1);return;}
    if(event.key==='Home'){event.preventDefault();focusBox(0);return;}
    if(event.key==='End'){event.preventDefault();focusBox(PIN_LENGTH-1);return;}
    if(event.key==='Delete'){event.preventDefault();const next=[...digits];next[index]='';emit(next);return;}
   }}/>)}
  </div>
 </div>;
}
