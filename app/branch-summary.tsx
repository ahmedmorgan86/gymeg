'use client';
import type {GymState} from './lib/domain';
import {branchTotals,branchTotalsSum} from './lib/branch-totals';

/** One row per branch of the club, so an owner running more than one branch can see the
 *  whole club without switching the branch selector six times. Read-only: it aggregates the
 *  state the workspace already loaded, it never writes. */
export default function BranchSummary({state:s,ar,today,onBranch}:{state:GymState;ar:boolean;today:string;onBranch?:(branch:string)=>void}){
 const t=(a:string,e:string)=>ar?a:e;
 const money=(v:number)=>new Intl.NumberFormat(ar?'ar-EG':'en-GB',{style:'currency',currency:s.settings.currency}).format(v/100);
 const soon=(d:string)=>{const limit=new Date(today+'T00:00:00Z');limit.setUTCDate(limit.getUTCDate()+7);return d<=limit.toISOString().slice(0,10);};
 const rows=branchTotals(s,today);
 const total=branchTotalsSum(rows);
 return <section className="card"><h2>{t('كل الفروع','All branches')}</h2>
  <p className="small">{t('أرقام كل فرع جنب بعضها: الأعضاء، الاشتراكات النشطة، اللي ينتهي خلال ٧ أيام، المتأخرات، والمحصّل اليوم. للقراءة فقط — للتحصيل أو التعديل افتح الفرع.','Every branch side by side: members, active memberships, ending within 7 days, outstanding dues and collected today. Read-only — open a branch to record anything.')}</p>
  <div className="table-scroll" tabIndex={0} role="region" aria-label={t('جدول قابل للتمرير','Scrollable table')}>
   <table><thead><tr>{[t('الفرع','Branch'),t('الأعضاء','Members'),t('نشط','Active'),t('ينتهي خلال ٧ أيام','Ends in 7 days'),t('متأخرات','Outstanding'),t('محصّل اليوم','Collected today')].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(r=><tr key={r.id}>
     <td>{onBranch?<button className="text-button" onClick={()=>onBranch(r.id)}>{r.name}</button>:r.name}</td>
     <td>{r.members}</td>
     <td>{r.active}</td>
     <td className={r.expiring?'overdue':''}>{r.expiring}</td>
     <td>{money(r.dues)}</td>
     <td>{money(r.collected)}</td>
    </tr>)}</tbody>
    {rows.length>1&&<tfoot><tr><th>{t('الإجمالي','Total')}</th><th>{total.members}</th><th>{total.active}</th><th>{total.expiring}</th><th>{money(total.dues)}</th><th>{money(total.collected)}</th></tr></tfoot>}
   </table>
  </div>
 </section>;
}
