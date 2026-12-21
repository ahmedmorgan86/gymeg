// Optional real-browser check for the manual attendance picker at Ahmed's phone size, 390x844.
// Needs /tmp/harness (esbuild + puppeteer-core) and Chrome. Not part of `npm test`.
// Run: node --experimental-strip-types tests/checkin-picker.browser.mjs
// Renders the REAL CheckinPicker the attendance dialog uses and asserts what the 2026-12-17 report asked for:
// the member's state and the expected outcome appear as soon as a member is chosen, an ineligible member says
// why, and the picker searches by name and by card.
import {createRequire} from 'node:module';import http from 'node:http';
const req=createRequire('/tmp/harness/');const esbuild=req('esbuild'),puppeteer=req('puppeteer-core');
const {emptyState}=await import('../app/lib/domain.ts');
const {normalize}=await import('../app/lib/extensions.ts');
const state=normalize(emptyState());
state.settings.timezone='Africa/Cairo';state.settings.currency='EGP';state.branches=[{id:'a',name:'A'}];
state.settings.reception={autoExitMinutes:120,warningDays:5,blockDebt:false};
const base={branch:'a',joined:'2026-01-01',demo:false};
state.members=[
 {...base,id:'m1',name:'عضو ساري',phone:'01000000001',expires:'2026-12-31',membershipPeriods:[{id:'p1',plan:'pl',start:'2026-10-01',end:'2026-12-31',quotaMode:'days',visits:null}]},
 {...base,id:'m2',name:'عضو منتهي',phone:'01000000002',expires:'2026-09-30',membershipPeriods:[{id:'p2',plan:'pl',start:'2026-09-01',end:'2026-09-30',quotaMode:'days',visits:null}]},
 {...base,id:'m3',name:'عضو مجمد',phone:'01000000003',expires:'2026-12-31',freezes:[{from:'2026-10-01',to:'2026-12-31'}],membershipPeriods:[{id:'p3',plan:'pl',start:'2026-10-01',end:'2026-12-31',quotaMode:'days',visits:null}]},
 {...base,id:'m4',name:'عضو بكارنيه',phone:'01000000004',card:'CARD-7788',expires:'2026-12-31',membershipPeriods:[{id:'p4',plan:'pl',start:'2026-10-01',end:'2026-12-31',quotaMode:'days',visits:null}]},
];
state.plans=[{id:'pl',name:'شهري',days:30,visits:null,minor:10000,branch:'a',archived:false}];
state.invoices=[];state.payments=[];state.visits=[];
const js=await esbuild.build({stdin:{contents:`import {createRoot} from 'react-dom/client';import React,{useState} from 'react';import CheckinPicker from './app/checkin-picker.tsx';
function App(){const p=window.__P;const[value,setValue]=useState(''),[query,setQuery]=useState('');window.__set=setValue;window.__setQ=setQuery;
 return React.createElement('div',{className:'wrap'},React.createElement('form',null,React.createElement(CheckinPicker,{state:p.state,members:p.state.members,today:'2026-10-24',value,onChange:setValue,query,onQuery:setQuery,ar:true,label:m=>m.name})));
}
createRoot(document.getElementById('r')).render(React.createElement(App));`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',loader:{'.tsx':'tsx','.ts':'ts','.css':'local-css'},define:{'process.env.NODE_ENV':'"development"'},outdir:'/tmp/hout4'}).then(r=>r.outputFiles);
const pick=ext=>js.filter(f=>f.path.endsWith(ext)).map(f=>f.text).join('\n');
const code=pick('.js'),css=pick('.css');
const props=JSON.stringify({state});
const server=http.createServer((rq,rs)=>{
 if(rq.url==='/app.js'){rs.writeHead(200,{'content-type':'text/javascript'});return rs.end(code);}
 rs.writeHead(200,{'content-type':'text/html'});rs.end(`<!doctype html><meta charset=utf-8><style>body{margin:0;font-family:sans-serif}.wrap{padding:12px}${css}</style><script>window.process={env:{}}</script><div id=r></div><script>window.__P=${props.replace(/</g,'\\u003c')}</script><script src="/app.js"></script>`);
});
await new Promise(r=>server.listen(0,r));const port=server.address().port;
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu'],headless:'new'});
let ok=true;const check=(c,msg)=>{console.log(c?'PASS':'FAIL',msg);if(!c)ok=false;};
const text=page=>page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').trim());
try{
 const page=await browser.newPage();await page.setViewport({width:390,height:844});
 page.on('pageerror',x=>console.log('pageerror:',String(x.stack??x).slice(0,700)));
 await page.goto(`http://localhost:${port}/`);await page.waitForSelector('select[name=member]');await new Promise(r=>setTimeout(r,300));
 const options=await page.$$eval('select[name=member] option',o=>o.map(x=>x.textContent));
 check(options.length===5,'every non-archived member is offered: '+options.length);
 // eligible member
 await page.select('select[name=member]','m1');await new Promise(r=>setTimeout(r,250));
 let t=await text(page);
 check(/حالة العضوية: ساري/.test(t),'eligible member shows an active state: '+t.slice(0,160));
 check(await page.$eval('[role=status]',e=>e.getAttribute('data-eligible'))==='yes','eligible member is marked eligible');
 // expired member
 await page.select('select[name=member]','m2');await new Promise(r=>setTimeout(r,250));
 t=await text(page);
 check(/حالة العضوية: غير ساري/.test(t),'expired member is shown as not active');
 check(/الاشتراك منتهٍ أو لم يبدأ بعد/.test(t),'expired member says why');
 check(await page.$eval('[role=status]',e=>e.getAttribute('data-eligible'))==='no','expired member is marked ineligible');
 const box=await page.$eval('[role=status]',e=>{const r=e.getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right};});
 check(box.top>=0&&box.bottom<=844&&box.left>=0&&box.right<=390,'the state notice is inside the 390x844 viewport: '+JSON.stringify(box));
 // frozen member
 await page.select('select[name=member]','m3');await new Promise(r=>setTimeout(r,250));
 check(/مجمّد/.test(await text(page)),'frozen member is shown as frozen');
 // search by card, then by name
 await page.evaluate(()=>window.__setQ('CARD-7788'));await new Promise(r=>setTimeout(r,250));
 let opts=await page.$$eval('select[name=member] option',o=>o.map(x=>x.textContent));
 check(opts.length===2&&opts[1].includes('عضو بكارنيه'),'search by card narrows the list: '+JSON.stringify(opts));
 await page.evaluate(()=>window.__setQ('عضو منتهي'));await new Promise(r=>setTimeout(r,250));
 opts=await page.$$eval('select[name=member] option',o=>o.map(x=>x.textContent));
 check(opts.length===2&&opts[1].includes('عضو منتهي'),'search by name narrows the list: '+JSON.stringify(opts));
 await page.evaluate(()=>window.__setQ('لا يوجد'));await new Promise(r=>setTimeout(r,250));
 check(/لا عضو بهذا الاسم أو الرقم/.test(await text(page)),'a search with no match says so');
}finally{await browser.close();server.close();}
console.log(ok?'ALL PASS':'FAILURES');process.exit(ok?0:1);
