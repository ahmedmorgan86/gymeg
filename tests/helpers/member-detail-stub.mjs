// The console loads a member's file on demand from /api/workspace/member-detail. UI suites that
// render the console stub fetch by hand, so this answers that call the way the route does: from
// the same state, through the app's own computeStoredSummary, at the clock the screen runs on.
import {computeStoredSummary,publicStored} from '../../app/lib/member-summary-model.ts';

export function memberDetailPayload(state,id,asOf){
 const m=(state.members??[]).find(x=>x.id===id);
 if(!m)return{ok:false,status:404,json:async()=>({error:'notFound'})};
 const mine=a=>(a??[]).filter(x=>x.member===m.id);
 const mini={settings:state.settings,members:[m],visits:mine(state.visits),payments:mine(state.payments),invoices:mine(state.invoices),plans:[]};
 const stored=computeStoredSummary(mini,m,asOf||new Date().toISOString(),{allBranches:true});
 return{ok:true,json:async()=>({status:'ok',stored:publicStored(stored),invoices:mine(state.invoices).filter(i=>!i.voided),payments:mine(state.payments)})};
}
export function memberDetailBranch(state,url,clock){
 const u=new URL(String(url),'https://gymos.test');
 return u.pathname==='/api/workspace/member-detail'?memberDetailPayload(state,u.searchParams.get('member'),u.searchParams.get('asOf')||clock):null;
}
export function memberDetailStub(state,clock){return async url=>memberDetailBranch(state,url,clock)??{ok:false,status:404,json:async()=>({error:'notFound'})};}
