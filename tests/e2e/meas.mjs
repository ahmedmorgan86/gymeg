import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for (const [w,h] of [[1280,700],[1440,900]]) {
  const ctx=await b.newContext({viewport:{width:w,height:h}});
  const p=await ctx.newPage();
  await p.goto('https://gymeg.com/sign-in?register=1',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{
    const box=el=>el?(({x,y,width,height})=>({x:Math.round(x),y:Math.round(y),w:Math.round(width),h:Math.round(height)}))(el.getBoundingClientRect()):null;
    const shots=document.querySelector('[class*=panelShots]');
    const imgs=[...(shots?shots.querySelectorAll('img'):[])];
    return {panel:box(document.querySelector('[class*=panel]')),shots:box(shots),
      imgs:imgs.map(i=>({...box(i),nat:i.naturalWidth+'x'+i.naturalHeight,cls:i.className}))};
  });
  console.log(w+'x'+h, JSON.stringify(m));
  await ctx.close();
}
await b.close();
