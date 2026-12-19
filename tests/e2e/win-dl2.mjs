import {chromium} from '@playwright/test';
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({acceptDownloads:true});
const p=await ctx.newPage();
const [dl]=await Promise.all([
  p.waitForEvent('download',{timeout:60000}).catch(()=>null),
  p.goto('https://gymeg.com/downloads/windows',{waitUntil:'commit',timeout:45000}).catch(e=>console.log('NAV', e.message.split('\n')[0].slice(0,60))),
]);
if(dl){
  console.log('DOWNLOAD', JSON.stringify({name:dl.suggestedFilename(),url:dl.url().slice(0,120)}));
  const path=await dl.path();
  const {statSync}=await import('node:fs');
  console.log('SIZE', path?statSync(path).size:'?');
}else console.log('NO_DOWNLOAD');
await b.close();
