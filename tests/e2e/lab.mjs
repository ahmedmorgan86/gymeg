import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:365,height:750}});
await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
const m=await p.evaluate(()=>{
  const labels=[...document.querySelectorAll('form label')].slice(0,4).map(e=>{const s=getComputedStyle(e);return {mb:s.marginBottom,mt:s.marginTop,gap:s.rowGap,cls:(e.className||'').toString().slice(0,30)};});
  const form=document.querySelector('form');const fs=form?getComputedStyle(form):null;
  return {labels,formGap:fs?fs.rowGap:null,formDisplay:fs?fs.display:null};
});
console.log('LAB', JSON.stringify(m).slice(0,500));
await b.close();
