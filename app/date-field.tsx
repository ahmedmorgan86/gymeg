"use client";
import {useId,useRef,useState} from 'react';

// A date field that reads and accepts dd/mm/yyyy no matter what language the browser is set to.
// The native date input formats itself in the browser's own locale (Chrome ignores lang on it, so an
// en-US machine shows mm/dd/yyyy inside an Arabic form), which is a wrong-date risk on a birth date
// or a registration date. This field keeps the visible text in dd/mm/yyyy, keeps the stored value in
// ISO yyyy-mm-dd, and refuses a date that does not exist instead of passing it on.

const pad=(n:number)=>String(n).padStart(2,'0');
const isDay=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value);

/** ISO yyyy-mm-dd as dd/mm/yyyy; anything else becomes an empty string. */
export function displayDay(iso:string){return isDay(iso)?`${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}`:'';}

/** Group what has been typed so far into dd/mm/yyyy, keeping any separators the typist wrote. */
export function maskDay(text:string){
 const parts=text.split(/[^\d]+/);
 if(parts.length>1){
  const clean=[parts[0]??'',parts[1]??'',parts[2]??''].map(part=>part.replace(/\D/g,''));
  const out=[clean[0].slice(0,2),clean[1].slice(0,2),clean[2].slice(0,4)];
  while(out.length>1&&out[out.length-1]==='')out.pop();
  return out.join('/');
 }
 const digits=text.replace(/\D/g,'').slice(0,8);
 return [digits.slice(0,2),digits.slice(2,4),digits.slice(4,8)].filter(part=>part.length>0).join('/');
}

/** dd/mm/yyyy (or d/m/yyyy, any separator) as ISO yyyy-mm-dd, or null when it is not a real day. */
export function parseDay(text:string):string|null{
 const parts=text.split(/[^\d]+/).filter(part=>part.length>0);
 let day:number,month:number,year:number;
 if(parts.length===3&&parts[0].length<=2&&parts[1].length<=2&&parts[2].length===4){
  day=Number(parts[0]);month=Number(parts[1]);year=Number(parts[2]);
 }else{
  const digits=text.replace(/\D/g,'');
  if(digits.length!==8)return null;
  day=Number(digits.slice(0,2));month=Number(digits.slice(2,4));year=Number(digits.slice(4,8));
 }
 if(year<1900||year>2200||month<1||month>12||day<1)return null;
 const date=new Date(Date.UTC(year,month-1,day));
 if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return null;
 return `${year}-${pad(month)}-${pad(day)}`;
}

export default function DateField(p:{
 value?:string;
 defaultValue?:string;
 onChange?:(value:string)=>void;
 name?:string;
 max?:string;
 min?:string;
 required?:boolean;
 ar:boolean;
 errorClassName?:string;
 describedBy?:string;
 readOnly?:boolean;
 id?:string;
}){
 const errorId=useId();
 const picker=useRef<HTMLInputElement>(null),visible=useRef<HTMLInputElement>(null);
 const [iso,setIso]=useState(()=>p.value??p.defaultValue??'');
 const [text,setText]=useState(()=>displayDay(p.value??p.defaultValue??''));
 const [invalid,setInvalid]=useState(false);
 const [synced,setSynced]=useState(p.value??'');
 const [emitted,setEmitted]=useState<string|null>(null);
 // Follow the value when someone else changes it, but never overwrite what is being typed: our own
 // emitted value coming back through the parent is not an outside change.
 if(p.value!==undefined&&p.value!==synced){
  setSynced(p.value);
  if(p.value!==emitted){setIso(p.value);setText(displayDay(p.value));setInvalid(false);setEmitted(null);}
 }
 function emit(value:string){setIso(value);setEmitted(value);p.onChange?.(value);}
 function guard(bad:boolean){
  // A date the form must not accept still blocks the browser's own submit, in the page's language.
  visible.current?.setCustomValidity(bad?(p.ar?'التاريخ غير صحيح. اكتبه يوم/شهر/سنة، مثال 31/12/1990.':'That date is not valid. Write it as dd/mm/yyyy, for example 31/12/1990.'):'');
 }
 function apply(raw:string){
  const masked=maskDay(raw);
  setText(masked);
  if(!masked){setInvalid(false);guard(false);emit('');return;}
  const iso=parseDay(masked);
  if(!iso){
   const complete=masked.replace(/\D/g,'').length===8;
   setInvalid(complete);
   guard(complete);
   emit(complete?masked:'');
   return;
  }
  if((p.max&&iso>p.max)||(p.min&&iso<p.min)){setInvalid(true);guard(true);emit(masked);return;}
  setInvalid(false);guard(false);emit(iso);
 }
 function openPicker(){
  const element=picker.current;
  if(!element)return;
  const control=element as HTMLInputElement&{showPicker?:()=>void};
  if(typeof control.showPicker==='function')control.showPicker();
  else element.click();
 }
 return (
  <>
   <span style={{display:'flex',gap:6,alignItems:'center'}}>
    <input
     ref={visible}
     id={p.id}
     dir="ltr"
     inputMode="numeric"
     autoComplete="off"
     placeholder={p.ar?'يوم/شهر/سنة':'dd/mm/yyyy'}
     maxLength={10}
     value={text}
     readOnly={p.readOnly}
     required={p.required}
     aria-invalid={invalid||undefined}
     aria-describedby={invalid?errorId:p.describedBy}
     onChange={event=>apply(event.target.value)}
     style={{flex:1,minWidth:0}}
    />
    {!p.readOnly&&(
     <button
      type="button"
      aria-label={p.ar?'فتح التقويم':'Open the calendar'}
      onClick={openPicker}
      style={{border:'1px solid var(--line, #3a3550)',borderRadius:8,background:'transparent',color:'inherit',cursor:'pointer',padding:'0 8px',height:'100%',lineHeight:1}}
     >📅</button>
    )}
   </span>
   {p.name&&<input type="hidden" name={p.name} value={iso}/>}
   <input
    ref={picker}
    type="date"
    tabIndex={-1}
    aria-hidden="true"
    max={p.max}
    min={p.min}
    value={isDay(iso)?iso:''}
    onChange={event=>{const picked=event.target.value;if(!picked){apply('');return;}setIso(picked);setText(displayDay(picked));setInvalid(false);emit(picked);}}
    style={{position:'absolute',width:1,height:1,opacity:0,pointerEvents:'none'}}
   />
   {invalid&&(
    <small id={errorId} role="alert" className={p.errorClassName}>
     {p.ar?'التاريخ غير صحيح. اكتبه يوم/شهر/سنة، مثال 31/12/1990.':'That date is not valid. Write it as dd/mm/yyyy, for example 31/12/1990.'}
    </small>
   )}
  </>
 );
}
