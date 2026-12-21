import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for(const [w,h] of [[365,750],[365,800],[390,844]]){
  const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});
  await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{
    const r=e=>{const x=e.getBoundingClientRect();return {t:Math.round(x.top),b:Math.round(x.bottom),h:Math.round(x.height)};};
    const form=document.querySelector('form');
    const inputs=[...document.querySelectorAll('form input')].map(e=>r(e));
    const gaps=[];for(let i=1;i<inputs.length;i++)gaps.push(inputs[i].t-inputs[i-1].b);
    return {form:form?r(form):null,vh:window.innerHeight,docH:document.documentElement.scrollHeight,scroll:document.documentElement.scrollHeight>window.innerHeight+1,inputs,gaps};
  });
  console.log('REG'+w+'x'+h, JSON.stringify(m).slice(0,400));
  await p.close();
}
await b.close();
