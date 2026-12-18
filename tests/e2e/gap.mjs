import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:365,height:750}});
await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1000);
const m=await p.evaluate(()=>{
  const form=document.querySelector('form');
  const fs=form?getComputedStyle(form):null;
  const label=form?form.querySelector('label'):null;
  const ls=label?getComputedStyle(label):null;
  return {formCls:(form?.className||'').toString().slice(0,30),gap:fs?fs.rowGap:null,display:fs?fs.display:null,labelMb:ls?ls.marginBottom:null,labelParent:(label?.parentElement?.className||'').toString().slice(0,30)};
});
console.log('GAP', JSON.stringify(m));
await b.close();
