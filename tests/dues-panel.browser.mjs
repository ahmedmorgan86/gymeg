// Optional real-browser check for the Collections (dues) panel, at Ahmed's phone size 390x844.
// Needs /tmp/harness (esbuild + puppeteer-core) and Chrome. Not part of `npm test`.
// Run: node --experimental-strip-types --import ./tests/workspace-post-loader.mjs tests/dues-panel.browser.mjs
// Renders the REAL Operations dues tab against the REAL dues route and the REAL POST /api/workspace over PGlite,
// then asserts the three things the 2026-12-17 report asked for: paid invoices are hidden by default and shown by
// the filter, the collection form opens on selection and stays inside a 390x844 viewport, and a 250 payment on a
// 1,000 balance leaves 750 read back from the server.
import {createRequire} from 'node:module';import http from 'node:http';
const req=createRequire('/tmp/harness/');const esbuild=req('esbuild'),puppeteer=req('puppeteer-core');
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
const real=await bootstrapDb();globalThis.__postDb=real;
process.env.GYMOS_DUES='1';
const duesRoute=await import('../app/api/workspace/dues/route.ts');
const postRoute=await import('../app/api/workspace/route.ts');
const {splitState}=await import('../app/lib/entity-state.ts');
const {emptyState}=await import('../app/lib/domain.ts');
const {normalize}=await import('../app/lib/extensions.ts');
const license={mode:'perpetual',status:'active',starts_at:'2026-01-01T00:00:00Z',ends_at:null,maintenance_until:null};
const owner='A',tenant='t-A',branch='a';
globalThis.__qaContext={owner,tenantId:tenant,role:'owner',branches:null,license,user:{userId:'staff',displayName:'tester'}};
const s=normalize(emptyState());
s.branches=[{id:'a',name:'A'}];s.settings.timezone='Africa/Cairo';s.settings.currency='EGP';
s.plans=[{id:'pl',name:'شهري',days:30,visits:null,minor:1000,branch:'a',archived:false}];
s.members=[
 {id:'m1',name:'عضو مدفوع',phone:'01000000001',branch:'a',joined:'2026-01-01',expires:'2026-12-31',demo:false,membershipPeriods:[{id:'pp1',plan:'pl',start:'2026-01-01',end:'2026-12-31'}]},
 {id:'m2',name:'عضو متأخر',phone:'01000000002',branch:'a',joined:'2026-01-01',expires:'2026-12-31',demo:false,membershipPeriods:[{id:'pp2',plan:'pl',start:'2026-01-01',end:'2026-12-31'}]},
];
s.visits=[];s.events=[];
s.payments=[{id:'p1',member:'m1',branch:'a',minor:50000,day:'2026-03-10',method:'cash'}];
s.invoices=[
 {id:'inv-paid',member:'m1',branch:'a',title:'اشتراك مدفوع',total:50000,due:'2026-03-10',allocations:[{payment:'p1',minor:50000}]},
 {id:'inv-due',member:'m1',branch:'a',title:'اشتراك مستحق',total:100000,due:'2026-03-10',allocations:[]},
 {id:'inv-due2',member:'m2',branch:'a',title:'اشتراك عضو آخر',total:30000,due:'2026-03-12',allocations:[]},
];
const {metadata,entities}=splitState(s);
await real.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,5,$3)',[owner,JSON.stringify({...metadata,_entityStorage:1}),'2026-03-15']);
for(const e of entities)await real.query('INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) VALUES($1,$2,$3,$4,$5,$6)',[owner,e.collection,e.entity_id,e.position,e.branch,JSON.stringify(e.payload)]);

const js=await esbuild.build({stdin:{contents:`import {createRoot} from 'react-dom/client';import React from 'react';import Operations from './app/operations.tsx';const p=window.__P;
createRoot(document.getElementById('r')).render(React.createElement(Operations,{...p,initialTab:'dues',revision:5,busy:false,mutate:window.__mutate,reload:async()=>{},checkIn:async()=>'saved',online:true,pendingCount:0,sync:async()=>{},role:p.role}));`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',loader:{'.tsx':'tsx','.ts':'ts','.css':'local-css'},define:{'process.env.NODE_ENV':'"development"','process.env.NEXT_PUBLIC_GYMOS_DUES':'"1"','process.env.NEXT_PUBLIC_GYMOS_LAZY_STRICT':'"0"','process.env.NEXT_PUBLIC_GYMOS_MEMBER_SUMMARIES':'"0"'},alias:{'next/image':'/workspace/gymeg/tests/browser-img-stub.tsx'},external:[],outdir:'/tmp/hout3'}).then(r=>r.outputFiles);
const pick=ext=>js.filter(f=>f.path.endsWith(ext)).map(f=>f.text).join('\n');
const css=pick('.css'),code=pick('.js');
const props=JSON.stringify({state:{...s,events:[],receipts:[]},branch,owner:tenant,role:'owner',ar:true,today:'2026-03-15',canEdit:true,admin:true});
const reqs=[];
const server=http.createServer(async(rq,rs)=>{
 if(rq.url.startsWith('/api/workspace/dues')){reqs.push(rq.url);const r=await duesRoute.GET(new Request('http://'+rq.headers.host+rq.url,{headers:{'X-GymOS-Tenant':rq.headers['x-gymos-tenant']??''}}));rs.writeHead(r.status,{'content-type':'application/json'});return rs.end(await r.text());}
 if(rq.url==='/api/workspace'){let body='';for await(const c of rq)body+=c;const r=await postRoute.POST(new Request('http://'+rq.headers.host+'/api/workspace',{method:'POST',headers:{'content-type':'application/json','origin':'http://'+rq.headers.host,'X-GymOS-Tenant':rq.headers['x-gymos-tenant']??'','X-GymOS-Sync-Mode':'delta'},body}));rs.writeHead(r.status,{'content-type':'application/json'});return rs.end(await r.text());}
 if(rq.url==='/app.js'){rs.writeHead(200,{'content-type':'text/javascript'});return rs.end(code);}
 rs.writeHead(200,{'content-type':'text/html'});rs.end(`<!doctype html><meta charset=utf-8><style>${css}</style><script>window.process={env:{}};window.__REV=5;window.__mutate=async op=>{const r=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json','X-GymOS-Tenant':'${tenant}','X-GymOS-Sync-Mode':'delta'},body:JSON.stringify({operation:{...op,branch:'${branch}'},requestId:crypto.randomUUID(),revision:window.__REV})});const d=await r.json().catch(()=>({}));if(!r.ok){window.__mutErr=JSON.stringify(d);return false;}if(typeof d.revision==='number')window.__REV=d.revision;return true;}</script><div id=r></div><script>window.__P=${props.replace(/</g,'\\u003c')}</script><script src="/app.js"></script>`);});
await new Promise(r=>server.listen(0,r));const port=server.address().port;
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu'],headless:'new'});
let ok=true;const check=(c,msg)=>{console.log(c?'PASS':'FAIL',msg);if(!c)ok=false;};
try{
 const page=await browser.newPage();await page.setViewport({width:390,height:844});
 page.on('pageerror',x=>console.log('pageerror:',String(x.stack??x).slice(0,900)));
 await page.goto(`http://localhost:${port}/`);await page.waitForSelector('.operations-page',{timeout:20000});await new Promise(r=>setTimeout(r,1500));
 const rows=async()=>page.$$eval('table tbody tr',trs=>trs.map(t=>t.innerText.replace(/\s+/g,' ').trim()));
 const open=await rows();console.log('default rows:',JSON.stringify(open));
 check(!open.some(r=>/اشتراك مدفوع/.test(r)),'paid invoice hidden by default');
 check(open.some(r=>/اشتراك مستحق/.test(r)),'invoice with a balance shown by default');
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>/كل الفواتير/.test(b.textContent)).click());
 await new Promise(r=>setTimeout(r,2500));
 console.log('dues requests',JSON.stringify(reqs));
 const all=await rows();console.log('all rows:',JSON.stringify(all));
 check(all.some(r=>/اشتراك مدفوع/.test(r)),'paid invoice appears under All invoices');
 check(all.length===3,'all invoices lists 3 rows: '+all.length);
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>/كل الفواتير/.test(b.textContent)).click());
 await new Promise(r=>setTimeout(r,1200));
 // select the 1,000 invoice row
 await page.evaluate(()=>{const tr=[...document.querySelectorAll('table tbody tr')].find(t=>/اشتراك مستحق/.test(t.innerText));tr.querySelector('button').click();});
 await page.waitForSelector('[role=dialog]',{timeout:8000});await new Promise(r=>setTimeout(r,600));
 const box=await page.$eval('[role=dialog]',e=>{const r=e.getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right,w:r.width,h:r.height};});
 console.log('panel box',JSON.stringify(box));
 check(box.top>=-1&&box.bottom<=845,'panel sits inside the 390x844 viewport');
 const amount=await page.$eval('input[name=amount]',e=>{const r=e.getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right,max:e.max};});
 console.log('amount input',JSON.stringify(amount));
 check(amount.top>=0&&amount.bottom<=844,'amount field is inside the viewport without scrolling');
 check(amount.max==='1000','amount max is the server balance 1000: '+amount.max);
 const panelText=await page.$eval('[role=dialog]',e=>e.innerText.replace(/\s+/g,' '));
 check(/عضو مدفوع/.test(panelText),'panel names the member');
 check(/اشتراك مستحق/.test(panelText),'panel names the plan');
 check(/10\/03\/2026|2026-03-10|مارس/.test(panelText),'panel shows the due date: '+panelText.slice(0,200));
 check(/1,?000/.test(panelText),'panel shows the 1,000 remaining');
 await page.type('input[name=amount]','250');
 await page.evaluate(()=>[...document.querySelectorAll('[role=dialog] button')].find(b=>/تحصيل القسط/.test(b.textContent)).click());
 await new Promise(r=>setTimeout(r,3000));
 const after=await page.$eval('[role=dialog]',e=>e.innerText.replace(/\s+/g,' '));
 const err=await page.evaluate(()=>window.__mutErr||'');
 console.log('after pay:',after.slice(0,300),'err',err);
 check(/750/.test(after),'remaining reads 750 from the server after a 250 payment');
 const headline=await page.$eval('.operations-page .card h2',e=>e.innerText.replace(/\s+/g,' '));
 console.log('headline:',headline);
 check(/1,?050|1050/.test(headline),'headline total dropped from 1,300 to 1,050: '+headline);
 // the same invoice on a desktop: a side panel against the inline end, the list still beside it
 await page.setViewport({width:1280,height:900});await new Promise(r=>setTimeout(r,400));
 await page.evaluate(()=>document.querySelector('[role=dialog] button[aria-label]')?.click());
 await new Promise(r=>setTimeout(r,300));
 await page.evaluate(()=>{const tr=[...document.querySelectorAll('table tbody tr')].find(t=>/اشتراك مستحق/.test(t.innerText));tr.querySelector('button').click();});
 await page.waitForSelector('[role=dialog]',{timeout:8000});await new Promise(r=>setTimeout(r,500));
 const desk=await page.evaluate(()=>{const d=document.querySelector('[role=dialog]').getBoundingClientRect();const t=document.querySelector('table').getBoundingClientRect();
  return{left:Math.round(d.left),right:Math.round(d.right),w:Math.round(d.width),h:Math.round(d.height),tableVisible:t.width>200&&t.right<=d.left+1,vw:window.innerWidth,vh:window.innerHeight};});
 console.log('desktop panel',JSON.stringify(desk));
 check(desk.w<=520,'the desktop panel is a side panel, not a full-width card: '+desk.w);
 check(desk.right>=desk.vw-1,'the desktop panel is anchored to the inline end: '+desk.right+'/'+desk.vw);
 check(desk.h>=desk.vh-2,'the desktop panel runs the full height: '+desk.h+'/'+desk.vh);
 check(desk.tableVisible,'the invoice list stays visible beside the panel');
 await page.screenshot({path:'/tmp/signin-shots/dues-panel-1280.png'});
}finally{await browser.close();server.close();}
console.log(ok?'ALL PASS':'FAILURES');process.exit(ok?0:1);
