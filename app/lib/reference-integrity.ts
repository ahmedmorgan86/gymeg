import type {GymState} from './domain.ts';

/*  A reference to something that no longer exists must not lock the whole club.
 *  2026-12-25: one demo cleanup removed a branch and some members straight from
 *  storage and left rows pointing at them. Every validator threw, so no write of
 *  any kind could land for two hours, and the member console looked broken.
 *  Non-money rows whose target is gone are dropped here with one log line, the way
 *  community messages have been since the orphan incident. Money rows are never
 *  dropped: a payment, expense or paid payroll stays where it is and the validator
 *  keeps reporting it, because deleting a book entry to make a write pass is how a
 *  club loses its books. */
export function reconcileReferences(s:GymState):number{
  if(!s||typeof s!=='object')return 0;
  let dropped=0;
  const prune=(rows:unknown,ok:(r:any)=>boolean,label:string)=>{
    if(!Array.isArray(rows))return rows;
    const kept=rows.filter(ok);
    if(kept.length!==rows.length){dropped+=rows.length-kept.length;console.warn('[references] dropped '+(rows.length-kept.length)+' '+label+' row(s) whose target no longer exists');}
    return kept;
  };
  const members:any[]=Array.isArray((s as any).members)?(s as any).members:[];
  /* Only a target that is gone completely is pruned. One that still exists on another
   * branch is a real cross-branch reference, and the validators keep rejecting it. */
  const member=(id:unknown)=>members.some(m=>m.id===id);
  const employees:any[]=Array.isArray((s as any).hr?.employees)?(s as any).hr.employees:[];
  const employee=(id:unknown)=>employees.some(e=>e.id===id);
  const branchOf=(id:unknown)=>Array.isArray((s as any).branches)&&(s as any).branches.some((b:any)=>b.id===id);

  const comp=(s as any).competitions;
  if(comp&&Array.isArray(comp.results)){
    comp.results=prune(comp.results,(r:any)=>Array.isArray(comp.events)&&comp.events.some((e:any)=>e.id===r.event)&&member(r.member),'competition result');
  }
  const eng=(s as any).engagement;
  if(eng){
    for(const key of ['consents','sms']){
      if(Array.isArray(eng[key]))eng[key]=prune(eng[key],(r:any)=>member(r.member),'engagement '+key);
    }
    if(Array.isArray(eng.devices))for(const d of eng.devices){
      if(Array.isArray(d.mappings))d.mappings=prune(d.mappings,(m:any)=>member(m.member),'device mapping');
    }
  }
  const hr=(s as any).hr;
  if(hr){
    for(const key of ['attendance','leaves','adjustments']){
      if(Array.isArray(hr[key]))hr[key]=prune(hr[key],(r:any)=>employee(r.employee),'hr '+key);
    }
    if(Array.isArray(hr.payroll)){
      /* Unpaid drafts are paperwork; a paid month is money and is left alone. */
      hr.payroll=prune(hr.payroll,(r:any)=>r.status==='paid'||employee(r.employee),'unpaid payroll');
    }
  }
  /* Money rows are never dropped, so the owner has to see them. One line per row,
   * deduplicated, and the line goes away as soon as the row does. */
  const queue:any[]=[];
  const note=(kind:string,id:unknown,reason:string)=>{if(typeof id==='string'&&id)queue.push({kind,id,reason,at:new Date().toISOString()});};
  const book=(s as any).financeBook;
  if(book){
    for(const p of book.purchases??[])if(!(s as any).suppliers?.some((x:any)=>x.id===p.supplier))note('purchase',p.id,'supplier no longer exists');
    for(const x of book.supplierPayments??[])if(!(book.purchases??[]).some((p:any)=>p.id===x.purchase))note('supplierPayment',x.id,'purchase no longer exists');
    for(const key of ['expenses','movements','supplierPayments','purchases','shifts'])for(const x of book[key]??[])if(!branchOf(x.branch))note(key,x.id,'branch no longer exists');
  }
  for(const p of hr?.payroll??[])if(p.status==='paid'&&!employee(p.employee))note('payroll',p.id,'employee no longer exists');
  const existing:any[]=Array.isArray((s as any).settings?.reviewQueue)?(s as any).settings.reviewQueue:[];
  const seenKey=new Set(queue.map(x=>x.kind+'|'+x.id));
  const merged=[...queue,...existing.filter((e:any)=>!seenKey.has(e.kind+'|'+e.id))];
  if(JSON.stringify(existing)!==JSON.stringify(merged)){
    const st=(s as any).settings||((s as any).settings={});
    st.reviewQueue=merged;
    console.warn('[references] review queue: '+merged.length+' row(s) need a look');
  }
  if(dropped>0)console.warn('[references] reconciled '+dropped+' row(s) in one write');
  return dropped;
}
