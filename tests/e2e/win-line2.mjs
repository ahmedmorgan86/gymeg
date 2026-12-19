import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
for(const [w,h,tag] of [[1280,900,'1280'],[390,844,'390']]){
  const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});
  await p.goto('https://gymeg.com/windows-install',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1200);
  const info=await p.evaluate(()=>{
    const line=[...document.querySelectorAll('small')].find(e=>/الإصدار/.test(e.textContent||''));
    const btn=[...document.querySelectorAll('a')].find(e=>/تحميل نسخة Windows/.test(e.textContent||''));
    if(!line)return {line:false};
    const lr=line.getBoundingClientRect(),br=btn?btn.getBoundingClientRect():null;
    return {line:true,text:(line.textContent||'').trim(),lineTop:Math.round(lr.top),btnBottom:br?Math.round(br.bottom):null,below:br?Math.round(lr.top-br.bottom):null};
  });
  console.log('WIN'+tag, JSON.stringify(info));
  await p.screenshot({path:`/downloads/after-win-${tag}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,520)}});
  await p.close();
}
await b.close();
