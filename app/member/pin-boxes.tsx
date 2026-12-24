"use client";
import {useEffect,useId,useRef,useState} from 'react';
import type {RefObject} from 'react';

export const PIN_LENGTH=6;

const toAsciiDigits=(raw:string)=>raw
 .replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660))
 .replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0))
 .replace(/[^0-9]/g,'');

const empty=()=>Array<string>(PIN_LENGTH).fill('');

/**
 * Six-box PIN entry. One box per digit, so the code reads as a code and not as a text
 * field: focus walks box to box as digits arrive, a pasted code fills the whole row,
 * backspace walks back, and a phone keyboard opens on the numbers.
 *
 * A rejected code is the parent's news to give: pass it in `error`. The row then shakes,
 * clears every box at once (never leaving half a code behind) and reads the reason out
 * through role="alert". A partial code is never reported as complete: `onComplete` fires
 * once, on the sixth digit, and again only after the row has been emptied.
 */
export default function PinBoxes({ar,label,autoComplete,disabled,error,onChange,onComplete}:{
 ar:boolean;
 label:string;
 autoComplete?:string;
 disabled?:boolean;
 error?:string|null;
 onChange:(value:string)=>void;
 onComplete?:(value:string)=>void;
}){
 const labelId=useId();
 const errorId=useId();
 const [digits,setDigits]=useState<string[]>(empty);
 const [shake,setShake]=useState(0);
 const boxes=useRef<Array<HTMLInputElement|null>>([]);
 const reported=useRef(false);
 const lastError=useRef('');
 const message=(error??'').trim();
 const filled=digits.filter(Boolean).length;

 const focusBox=(index:number)=>{
  const box=boxes.current[Math.max(0,Math.min(PIN_LENGTH-1,index))];
  if(box){box.focus();box.select();}
 };

 const commit=(next:string[])=>{
  const value=next.join('');
  setDigits(next);
  onChange(value);
  const full=next.every(digit=>digit!=='');
  if(full&&!reported.current){reported.current=true;onComplete?.(value);}
  if(!full)reported.current=false;
 };

 // A rejection clears the whole row in one step and puts the person back at the first box.
 useEffect(()=>{
  if(!message){lastError.current='';return;}
  if(message===lastError.current)return;
  lastError.current=message;
  reported.current=false;
  setDigits(empty());
  onChange('');
  setShake(count=>count+1);
 },[message]);

 // The row is re-keyed to restart the shake, so focus is placed after that render.
 useEffect(()=>{if(shake)focusBox(0);},[shake]);

 const write=(start:number,raw:string)=>{
  const clean=toAsciiDigits(raw);
  if(!clean)return;
  const next=[...digits];
  // A full code from a paste is the whole PIN wherever it was pasted; a shorter paste
  // continues from the box the person is in.
  const from=clean.length>=PIN_LENGTH?0:start;
  for(let i=0;i<clean.length&&from+i<PIN_LENGTH;i++)next[from+i]=clean[i];
  commit(next);
  focusBox(from+clean.length);
 };

 return <div className={'pin-boxes'+(message?' is-error':'')} role="group" aria-labelledby={labelId} aria-describedby={message?errorId:undefined}>
  <span id={labelId} className="pin-boxes-label">{label}</span>
  <div key={shake} className="pin-boxes-row" dir="ltr">
   {digits.map((digit,index)=><input key={index} ref={box=>{boxes.current[index]=box;}} className="pin-box" type="password" inputMode="numeric" pattern="[0-9]*" autoComplete={index===0?autoComplete:'off'} autoCapitalize="off" autoCorrect="off" spellCheck={false} disabled={disabled} value={digit} data-filled={digit?'true':'false'} aria-label={ar?`الخانة ${index+1} من ${PIN_LENGTH}`:`Digit ${index+1} of ${PIN_LENGTH}`} aria-invalid={message?'true':undefined} aria-describedby={message?errorId:undefined} onChange={event=>{
    const raw=event.target.value;
    // Typing over a filled box: the browser hands us the old digit plus the new one.
    if(raw.length===2&&toAsciiDigits(raw).length===2&&toAsciiDigits(raw)[0]===digit){write(index,raw.slice(-1));return;}
    write(index,raw);
   }} onPaste={event=>{event.preventDefault();write(index,event.clipboardData.getData('text'));}} onFocus={event=>event.currentTarget.select()} onClick={event=>event.currentTarget.select()} onKeyDown={event=>{
    if(event.key==='Backspace'){event.preventDefault();const next=[...digits];if(next[index]){next[index]='';commit(next);focusBox(index);}else{next[Math.max(0,index-1)]='';commit(next);focusBox(index-1);}return;}
    if(event.key==='ArrowLeft'){event.preventDefault();focusBox(index-1);return;}
    if(event.key==='ArrowRight'){event.preventDefault();focusBox(index+1);return;}
    if(event.key==='Home'){event.preventDefault();focusBox(0);return;}
    if(event.key==='End'){event.preventDefault();focusBox(PIN_LENGTH-1);return;}
    if(event.key==='Delete'){event.preventDefault();const next=[...digits];next[index]='';commit(next);return;}
   }}/>)}
  </div>
  <span className="pin-boxes-live" aria-live="polite" aria-atomic="true">{filled?ar?`${filled} من ${PIN_LENGTH} أرقام`:`${filled} of ${PIN_LENGTH} digits`:''}</span>
  {message&&<p id={errorId} className="pin-boxes-error" role="alert">{message}</p>}
 </div>;
}

/**
 * One field for a whole six-digit PIN, with the six digits inside it. The forced PIN change used to
 * show three rows of six boxes - eighteen boxes for three numbers - and a member standing at the
 * club door was asked to type eighteen digits one box at a time (24 Dec review). One field per
 * number gives paste and password managers the shape they already handle, and the digits stay in
 * reading order because the field itself is dir="ltr" inside an RTL page.
 */
export function PinField({ar,label,autoComplete,disabled,error,value,onChange,onComplete,name,focusRef}:{
 ar:boolean;
 label:string;
 autoComplete?:string;
 disabled?:boolean;
 error?:string|null;
 value:string;
 onChange:(value:string)=>void;
 onComplete?:(value:string)=>void;
 name?:string;
 /** The input itself, so the form can hand the caret to the next field when this one is full. */
 focusRef?:RefObject<HTMLInputElement|null>;
}){
 const id=useId(),errorId=useId();
 const message=(error??'').trim();
 const accept=(raw:string)=>{
  const digits=toAsciiDigits(raw).slice(0,PIN_LENGTH);
  onChange(digits);
  if(digits.length===PIN_LENGTH)onComplete?.(digits);
 };
 return <div className={'pin-field'+(message?' is-error':'')}>
  <label className="pin-field-label" htmlFor={id}>{label}</label>
  <input id={id} ref={focusRef} name={name} className="pin-field-input" type="password" inputMode="numeric" pattern="[0-9]*"
   dir="ltr" autoComplete={autoComplete} maxLength={PIN_LENGTH} value={value} disabled={disabled}
   aria-invalid={message?true:undefined} aria-describedby={message?errorId:undefined}
   onChange={event=>accept(event.target.value)}
   onPaste={event=>{event.preventDefault();accept(event.clipboardData.getData('text'));}}/>
  <span className="pin-field-live" aria-live="polite" aria-atomic="true">{ar?`${value.length} من ${PIN_LENGTH} أرقام`:`${value.length} of ${PIN_LENGTH} digits`}</span>
  {message&&<p className="pin-boxes-error" id={errorId} role="alert">{message}</p>}
 </div>;
}
