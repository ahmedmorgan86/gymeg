import {chromium} from '@playwright/test';
import fs from 'fs';
const U=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/username','utf8').trim();
const P=fs.readFileSync('/home/sandbox/.vault/gymeg-rehearsal-owner-ahmed-morgan2009-gymegtest1-803437/password','utf8').trim();
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
await p.goto('https://gymeg.com/sign-in',{waitUntil:'networkidle',timeout:60000});
await p.locator('input[name=email]').first().type(U,{delay:3});
await p.locator('input[name=password]').first().type(P,{delay:3});
await Promise.all([p.waitForNavigation({timeout:45000}),p.locator('button.primary').first().click()]);
await p.waitForTimeout(2500);
await Promise.all([p.waitForNavigation({timeout:45000}).catch(()=>{}),p.getByRole('button',{name:/دخول لوحة النادي/}).first().click()]);
// wait until the workspace packet is really in: the club name in the switcher
await p.waitForFunction(()=>/TEST CLUB/.test((document.querySelector('.workspace-switch')?.textContent)||''),{timeout:30000}).catch(()=>{});
await p.waitForTimeout(1500);
await p.evaluate(()=>document.querySelectorAll('details.nav-group').forEach(d=>d.open=true));
await p.waitForTimeout(500);
async function nav(label){
  await p.getByRole('button',{name:label,exact:true}).click({timeout:10000});
  await p.waitForTimeout(4000);
  return await p.evaluate(()=>[...document.querySelectorAll('nav button[aria-current="page"]')].map(b=>(b.textContent||'').trim()));
}
console.log('NAV_SUBS', JSON.stringify(await nav('الاشتراكات والمستحقات')));
const tabs=await p.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(t=>t&&t.length<24&&/مستحق|فاتور|تجديد|باق/.test(t)).slice(0,8));
console.log('TABS', JSON.stringify(tabs));
const t=await p.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(e=>/اشتراك وتجديد/.test((e.textContent||'').trim()));if(el){el.click();return (el.textContent||'').trim();}return null;});
console.log('TAB_CLICK', t);
await p.waitForTimeout(3500);
const st=await p.evaluate(()=>({pressed:[...document.querySelectorAll('button[aria-pressed]')].map(x=>({t:(x.textContent||'').trim().slice(0,18),on:x.getAttribute('aria-pressed')})).slice(0,3),rows:document.querySelectorAll('table tbody tr').length,hasAll:/كل الفواتير/.test(document.body.innerText)}));
console.log('DUES', JSON.stringify(st));
await p.screenshot({path:'/downloads/m-renew-1280.png'});
const state=await p.evaluate(()=>{
  const txt=document.body.innerText.replace(/\n+/g,' | ');
  const sel=document.querySelector('select');
  const btn=[...document.querySelectorAll('button')].find(b=>/اعتماد التجديد|تجديد/.test((b.textContent||'').trim()));
  const br=btn?btn.getBoundingClientRect():null;
  return {memberSelect:!!sel, options:sel?[...sel.options].length:0, confirmBtn:btn?(btn.textContent||'').trim():null, btnY:br?Math.round(br.y):null,
    preview:/تبدأ/.test(txt)&&/تنتهي/.test(txt), previewText:(txt.match(/تبدأ[^|]{0,120}/)||[''])[0]};
});
console.log('RENEW_BEFORE', JSON.stringify(state).slice(0,500));
if(state.memberSelect){
  const sel=p.locator('select').first();
  const opts=await sel.locator('option').allTextContents();
  const idx=opts.findIndex(o=>/تجربة عضو رسائل/.test(o));
  if(idx>0){await sel.selectOption({index:idx});await p.waitForTimeout(2500);}
  const planSel=p.locator('select[name=plan]').first();
  if(await planSel.count()){
    const pops=await planSel.locator('option').allTextContents();
    const pidx=pops.findIndex(o=>/API Write Check/.test(o));
    if(pidx>0){await planSel.selectOption({index:pidx});await p.waitForTimeout(2000);}
    console.log('PLAN_CHOSEN', pops[pidx]||'none');
  }
  const after=await p.evaluate(()=>{const el=[...document.querySelectorAll('[role=status],p,div')].find(e=>/تبدأ/.test(e.textContent||'')&&/تنتهي/.test(e.textContent||'')&&(e.textContent||'').length<400);const btns=[...document.querySelectorAll('button')].map(b=>(b.textContent||'').trim()).filter(t=>/تجديد|اعتماد|تحصيل/.test(t)).slice(0,4);return {preview:el?(el.textContent||'').replace(/\n+/g,' | ').slice(0,220):'NONE', btns};});
  console.log('RENEW_AFTER', JSON.stringify(after).slice(0,400));
  await p.screenshot({path:'/downloads/m2-renew-1280.png'});
}
await b.close();
