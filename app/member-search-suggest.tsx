'use client';
// The rows under a member search field: the matching members with their phone and the state of
// their subscription, and a row opens that member's file. The rows are computed by
// lib/member-search, so the dashboard, the console and the card printer offer the same people.
// It renders in the page flow under the field, capped and scrollable like the dashboard's
// results already were, so nothing above the field moves while the list grows.
import {useEffect,useId,useRef,useState} from 'react';
import type {MemberSuggestion} from './lib/member-search';
import {displayMemberPhone} from './lib/member-phone-format';

export default function MemberSearchSuggest({rows,ar,onPick}:{
 rows:MemberSuggestion[];ar:boolean;onPick:(id:string)=>void;
}){
 if(!rows.length)return null;
 const t=(a:string,e:string)=>ar?a:e;
 return <ul className="member-suggest" aria-live="polite" aria-label={t('اقتراحات البحث','Search suggestions')}>
  {rows.map(row=><li key={row.member.id}>
   <button type="button" className="member-suggest-row" onClick={()=>onPick(row.member.id)}>
    <strong className="ms-name">{row.member.name}</strong>
    {row.member.phone?<span className="ms-phone" dir="ltr">{displayMemberPhone(row.member.phone)}</span>:null}
    <span className={'ms-state '+row.tone}>{row.state}</span>
   </button></li>)}
 </ul>;
}

/**
 * The field and its list as one control. The list is drawn under the field and out of the page
 * flow, so nothing below it moves while someone types; the field keeps whatever filtering the
 * screen already did. Enter picks only when a row is highlighted, otherwise the key goes to the
 * form exactly as before, Escape closes the list and keeps the text, and a press outside closes it.
 */
export function MemberSearchField({query,onQuery,rows,ar,onPick,label,placeholder,title,autoComplete,onEnter}:{
 query:string;onQuery:(value:string)=>void;rows:MemberSuggestion[];ar:boolean;onPick:(id:string)=>void;
 label:string;placeholder:string;title?:string;autoComplete?:string;onEnter?:()=>void;
}){
 const [active,setActive]=useState(-1);
 const [dismissed,setDismissed]=useState(false);
 const wrap=useRef<HTMLSpanElement|null>(null);
 const id=useId();
 const open=!dismissed&&rows.length>0;
 useEffect(()=>{setDismissed(false);setActive(-1);},[query]);
 useEffect(()=>{
  if(!open)return;
  const down=(event:MouseEvent)=>{if(wrap.current&&!wrap.current.contains(event.target as Node))setDismissed(true);};
  document.addEventListener('mousedown',down);
  return ()=>document.removeEventListener('mousedown',down);
 },[open]);
 const choose=(id:string)=>{onPick(id);setDismissed(true);setActive(-1);};
 return <span className="member-search-field" ref={wrap}>
  <input type="search" value={query} onChange={e=>onQuery(e.target.value)} placeholder={placeholder} title={title}
   autoComplete={autoComplete??'off'} aria-label={label} aria-expanded={open}
   aria-controls={open?`${id}-list`:undefined} aria-autocomplete="list" aria-activedescendant={open&&active>=0?`${id}-row-${active}`:undefined}
   onKeyDown={e=>{
    if(open){
     if(e.key==='ArrowDown'){e.preventDefault();setActive(i=>(i+1)%rows.length);return;}
     if(e.key==='ArrowUp'){e.preventDefault();setActive(i=>(i<=0?rows.length-1:i-1));return;}
     if(e.key==='Escape'){e.preventDefault();setDismissed(true);setActive(-1);return;}
     if(e.key==='Enter'&&active>=0){e.preventDefault();choose(rows[active].member.id);return;}
    }
    if(e.key==='Enter'&&onEnter)onEnter();
   }}/>
  {open?<ul className="member-suggest" id={`${id}-list`} role="listbox" aria-label={ar?'اقتراحات البحث':'Search suggestions'}>
   {rows.map((row,index)=><li key={row.member.id} role="option" id={`${id}-row-${index}`} aria-selected={index===active}
     onMouseEnter={()=>setActive(index)} onMouseDown={e=>{e.preventDefault();choose(row.member.id);}}>
    <strong className="ms-name">{row.member.name}</strong>
    {row.member.phone?<span className="ms-phone" dir="ltr">{displayMemberPhone(row.member.phone)}</span>:null}
    <span className={'ms-state '+row.tone}>{row.state}</span>
   </li>)}
  </ul>:null}
 </span>;
}
