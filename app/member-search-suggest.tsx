'use client';
// The rows under a member search field: the matching members with their phone and the state of
// their subscription, and a row opens that member's file. The rows are computed by
// lib/member-search, so the dashboard, the console and the card printer offer the same people.
// It renders in the page flow under the field, capped and scrollable like the dashboard's
// results already were, so nothing above the field moves while the list grows.
import type {MemberSuggestion} from './lib/member-search';

export default function MemberSearchSuggest({rows,ar,onPick}:{
 rows:MemberSuggestion[];ar:boolean;onPick:(id:string)=>void;
}){
 if(!rows.length)return null;
 const t=(a:string,e:string)=>ar?a:e;
 return <ul className="member-suggest" aria-live="polite" aria-label={t('اقتراحات البحث','Search suggestions')}>
  {rows.map(row=><li key={row.member.id}>
   <button type="button" className="member-suggest-row" onClick={()=>onPick(row.member.id)}>
    <strong className="ms-name">{row.member.name}</strong>
    {row.member.phone?<span className="ms-phone" dir="ltr">{row.member.phone}</span>:null}
    <span className={'ms-state '+row.tone}>{row.state}</span>
   </button></li>)}
 </ul>;
}
