import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:365,height:750}});
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1500);
await p.evaluate(()=>{const d=document.querySelector('details[class*=mobileNav]');if(d)d.open=true;});
await p.waitForTimeout(800);
const m=await p.evaluate(()=>{
  const panel=document.querySelector('[class*=mobileNavPanel]');
  const header=document.querySelector('header');
  const site=document.querySelector('[class*=site]');
  const hero=document.querySelector('[class*=heroBand]');
  const st=e=>{const s=getComputedStyle(e);return {z:s.zIndex,pos:s.position,iso:s.isolation,tr:s.transform.slice(0,10),filter:s.filter,will:s.willChange};};
  const pr=panel.getBoundingClientRect();
  const at=document.elementFromPoint(Math.round(pr.left+10),Math.round(pr.top+10));
  const chain=[];let e=at;while(e&&e!==document.documentElement){chain.push({tag:e.tagName,cls:(e.className||'').toString().slice(0,30)});e=e.parentElement;}
  return {header:st(header),site:st(site),hero:st(hero),panel:st(panel),atPoint:{tag:at.tagName,cls:(at.className||'').toString().slice(0,30)},chain:chain.slice(0,4)};
});
console.log('STACK', JSON.stringify(m).slice(0,700));
await b.close();
