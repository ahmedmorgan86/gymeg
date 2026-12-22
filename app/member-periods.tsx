"use client";
// The member's terms, in order, on their own card. The panel showed the current term's dates and the
// cancel box for the booked one, but never a list: a receptionist could not answer "what has he got
// booked, and is it paid?" without opening invoices one by one (Ahmed, 2026-12-21).
//
// Display only. Nothing here writes, and a term that was cancelled stays in the list with its label:
// the history is the point of cancelling rather than deleting.
import type {Member} from './lib/domain';
import {membershipPeriods} from './lib/membership-periods';
import {displayDate} from './lib/display-date';

export default function MemberPeriods({member,today,ar,planName}:{
  member:Member;today:string;ar:boolean;planName:(id:string|null)=>string;
}){
  const t=(a:string,e:string)=>ar?a:e;
  const periods=membershipPeriods(member).slice().sort((a,b)=>(a.start<b.start?-1:a.start>b.start?1:0));
  // One term is already the card's own line; a list of one says nothing new.
  if(periods.length<2)return null;
  return <section className="card" aria-label={t('فترات الاشتراك','Subscription terms')}>
    <h3 style={{margin:'0 0 8px',fontSize:14}}>{t('فترات الاشتراك','Subscription terms')}</h3>
    <ul style={{margin:0,padding:0,listStyle:'none',display:'grid',gap:6}}>
      {periods.map(period=>{
        const current=!period.cancelled&&period.start<=today&&period.end>=today;
        const future=!period.cancelled&&period.start>today;
        const label=period.cancelled?t('ملغاة','Cancelled'):current?t('سارية','Current'):future?t('محجوزة','Booked'):t('منتهية','Ended');
        return <li key={period.id} style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'baseline',fontSize:13,opacity:period.cancelled?0.6:1}}>
          <b>{planName(period.plan)}</b>
          <span dir="ltr">{displayDate(period.start)} → {displayDate(period.end)}</span>
          <span style={{fontSize:11,opacity:0.8}}>{label}</span>
        </li>;
      })}
    </ul>
  </section>;
}
