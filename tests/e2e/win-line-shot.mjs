import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const p=await b.newPage({viewport:{width:1280,height:900}});
await p.goto('https://gymeg.com/windows-install',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1200);
const line=await p.evaluate(()=>{const e=[...document.querySelectorAll('small,.install-release')].find(x=>/الإصدار/.test(x.textContent||''));return e?(e.textContent||'').trim():'NONE';});
console.log('LINE', JSON.stringify(line));
await p.screenshot({path:'/downloads/win-version-line-1280.png',clip:{x:0,y:0,width:1280,height:520}});
await b.close();
