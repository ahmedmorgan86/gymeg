import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:390,height:844}});
await p.goto('https://gymeg.com/',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
await p.locator('details.mobileNav summary').first().click();
await p.waitForTimeout(800);
const m=await p.evaluate(()=>{
  const d=document.querySelector('details.mobileNav');
  const panel=d?d.querySelector('nav,div'):null;
  const r=panel?panel.getBoundingClientRect():null;
  const hit=r?document.elementFromPoint(Math.round(r.x+r.width/2),Math.round(r.y+40)):null;
  return {open:d?d.open:null,panel:r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}:null,hit:hit?(hit.tagName+'.'+(hit.className||'').toString().slice(0,20)):null};
});
console.log('MENU', JSON.stringify(m));
await p.screenshot({path:'/downloads/eight-menu-390.png',clip:{x:0,y:0,width:390,height:600}});
await b.close();
