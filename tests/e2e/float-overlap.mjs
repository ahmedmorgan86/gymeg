import {chromium} from '@playwright/test';
const BASE=process.env.BASE||'https://gymeg.com';
const sizes=(process.env.SIZES?JSON.parse(process.env.SIZES):[[1280,700],[1280,720],[1280,760],[1280,800],[1440,900],[1024,768],[390,844]]);
const b=await chromium.launch({channel:'chrome'});
for (const [w,h] of sizes) {
  for (const lang of ['ar','en']) {
    const p=await b.newPage({viewport:{width:w,height:h}});
    await p.goto(BASE+(lang==='en'?'/en':'/'),{waitUntil:'networkidle',timeout:60000});
    await p.waitForTimeout(2200);
    const out=await p.evaluate(()=>{
      const R=e=>{const q=e.getBoundingClientRect();return {t:q.top,b:q.bottom,l:q.left,r:q.right,w:q.width,h:q.height}};
      const inter=(a,b)=>!(a.r<=b.l||b.r<=a.l||a.b<=b.t||b.b<=a.t);
      const area=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
      // floats
      const isFixed=e=>e&&getComputedStyle(e).position==='fixed';
      const wa=[...document.querySelectorAll('a[href*="wa.me"]')].find(isFixed)||null;
      const floats=[];
      if(wa) floats.push({name:'whatsapp',...R(wa)});
      // assistant launcher: iframe or element bottom-right
      for (const e of document.querySelectorAll('.gymeg-embed__button, [class*=gymeg-embed]')) { if(!isFixed(e)&&!e.closest('.gymeg-embed')) continue; const q=e.getBoundingClientRect(); if(q.width>30&&q.height>30&&q.bottom>window.innerHeight-200) floats.push({name:'assistant-button',...R(e)}); }
      for (const f of document.querySelectorAll('iframe')) { const q=f.getBoundingClientRect(); if(q.width>40&&q.height>20&&q.bottom>window.innerHeight-160) floats.push({name:'assistant-iframe',...R(f)}); }
      const asst=[...document.querySelectorAll('body *')].filter(e=>e.children.length===0&&/assistant|مساعد/i.test(e.textContent||'')&&e.getBoundingClientRect().bottom>window.innerHeight-160);
      for(const e of asst) floats.push({name:'assistant-pill',...R(e)});
      // text + controls under the floats
      const hits=[];
      const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
      let n; const seen=new Set();
      while((n=walker.nextNode())){
        const t=(n.textContent||'').trim(); if(t.length<2) continue;
        const parent=n.parentElement; if(!parent) continue;
        if(parent.closest('script,style,noscript,.gymeg-embed')) continue;
        if(parent.closest('a[href*="wa.me"]')) continue;
        const rg=document.createRange(); rg.selectNodeContents(n);
        for (const q of rg.getClientRects()) {
          if(q.width<4||q.height<4) continue;
          if(q.top>window.innerHeight||q.bottom<0) continue;
          for (const f of floats) {
            if (inter(q,f) && area(q,f)>8) hits.push({float:f.name,text:t.slice(0,40),y:Math.round(q.top)+'-'+Math.round(q.bottom),x:Math.round(q.left)+'-'+Math.round(q.right)});
          }
        }
      }
      for (const c of document.querySelectorAll('a,button,summary,input')) {
        const q=R(c); if(q.t>window.innerHeight||q.b<0) continue;
        if(c===wa||c.closest('.gymeg-embed')) continue;
        for (const f of floats) if (inter(q,f)&&area(q,f)>8) hits.push({float:f.name,text:'<'+(c.tagName)+'> '+(c.textContent||'').trim().slice(0,30),y:Math.round(q.t)+'-'+Math.round(q.b),x:Math.round(q.l)+'-'+Math.round(q.r)});
      }
      const uniq=[...new Map(hits.map(h=>[h.float+h.text+h.y+h.x,h])).values()];
      return {floats:floats.map(f=>({name:f.name,x:Math.round(f.l)+'-'+Math.round(f.r),y:Math.round(f.t)+'-'+Math.round(f.b)})),hits:uniq.slice(0,8),count:uniq.length};
    });
    console.log(`${w}x${h} ${lang} floats=${JSON.stringify(out.floats)} overlaps=${out.count}`);
    for (const hh of out.hits) console.log('   ', JSON.stringify(hh));
    await p.close();
  }
}
await b.close();
