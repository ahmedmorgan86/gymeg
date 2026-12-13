// Keyboard-only check for the change-PIN dialog: focus lands on the first field, Tab and
// Shift+Tab stay inside, Escape closes, and closing returns focus to the opener.
// Run: node tests/pin-dialog-keyboard.browser.mjs
import {createRequire} from 'node:module';
import http from 'node:http';
const req=createRequire('/tmp/harness/');
const esbuild=req('esbuild'),puppeteer=req('puppeteer-core');
const stub=process.cwd()+'/tests/stubs/member-pin-form-stub.tsx';
const bundle=await esbuild.build({
 stdin:{contents:`import {createRoot} from 'react-dom/client';import React from 'react';import D from './app/member/member-pin-dialog.tsx';
  function App(){const [open,setOpen]=React.useState(false);globalThis.__setOpen=setOpen;
   return <div><button id="opener" onClick={()=>setOpen(true)}>Change PIN</button>{open&&<D ar={false} close={()=>setOpen(false)} onChanged={()=>setOpen(false)}/>}</div>;}
  createRoot(document.getElementById('r')).render(<App/>);`,resolveDir:process.cwd(),loader:'tsx'},
 bundle:true,write:false,format:'iife',jsx:'automatic',
 plugins:[{name:'stub-pin-form',setup(b){b.onResolve({filter:/member-pin-form$/},()=>({path:stub}));}}],
 define:{'process.env.NODE_ENV':'"production"'},
});
const js=bundle.outputFiles[0].text;
const server=http.createServer((rq,rs)=>{
 if(rq.url==='/app.js'){rs.writeHead(200,{'content-type':'text/javascript'});return rs.end(js);}
 rs.writeHead(200,{'content-type':'text/html'});
 rs.end('<!doctype html><meta charset=utf-8><style>.modal-backdrop{position:fixed;inset:0}.modal{background:#fff;padding:16px}</style><div id=r></div><script src="/app.js"></script>');
});
await new Promise(r=>server.listen(0,r));
const port=server.address().port;
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu'],headless:'new'});
let ok=true;const check=(c,msg)=>{console.log(c?'PASS':'FAIL',msg);if(!c)ok=false;};
try{
 const page=await browser.newPage();
 await page.setViewport({width:900,height:600});
 page.on('pageerror',e=>console.log('pageerror:',String(e).slice(0,200)));
 await page.goto(`http://localhost:${port}/`);
 await page.click('#opener');
 await page.waitForSelector('[role=dialog]');
 const active=()=>page.evaluate(()=>{const a=document.activeElement;return a?(a.getAttribute('name')||a.tagName.toLowerCase()):'none';});
 check(await active()==='current','first field has focus on open (got '+await active()+')');
 await page.screenshot({path:'/downloads/pin-dialog-focus-first-field.png'});
 // Tab walks the dialog and wraps inside it
 const stops=[];
 for(let i=0;i<6;i++){await page.keyboard.press('Tab');stops.push(await active());}
 check(stops.includes('next')&&stops.includes('button'),'Tab reaches the second field and the buttons: '+stops.join(' → '));
 const inside=await page.evaluate(()=>!!document.querySelector('[role=dialog]')?.contains(document.activeElement));
 check(inside,'focus never leaves the dialog while tabbing');
 await page.keyboard.down('Shift');await page.keyboard.press('Tab');await page.keyboard.up('Shift');
 check(await page.evaluate(()=>!!document.querySelector('[role=dialog]')?.contains(document.activeElement)),'Shift+Tab stays inside too');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('[role=dialog]'),{timeout:4000}).catch(()=>{});
 check(!await page.$('[role=dialog]'),'Escape closes the dialog');
 check(await page.evaluate(()=>document.activeElement?.id)==='opener','focus returns to the opener');
 await page.screenshot({path:'/downloads/pin-dialog-after-escape.png'});
} finally { await browser.close(); server.close(); }
console.log(ok?'ALL PASS':'FAILURES');
process.exit(ok?0:1);
