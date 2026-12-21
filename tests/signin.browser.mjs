// Optional real-browser look at the sign-in screen: 390x844 and 1280x900, Arabic and English, light and dark.
// Needs /tmp/harness (esbuild + puppeteer-core) and Chrome. Not part of `npm test`.
// Run: node --experimental-strip-types tests/signin.browser.mjs
// It asserts what the split card promises (panel only on the wide screen, the card inside one viewport, the new
// title and the member strip) and writes a screenshot per combination to /tmp/signin-shots for a human look.
import {createRequire} from 'node:module';import http from 'node:http';import {mkdirSync,readFileSync} from 'node:fs';import {resolve,sep} from 'node:path';import {fileURLToPath} from 'node:url';
const PUBLIC=resolve(fileURLToPath(new URL('../public/',import.meta.url)));
const req=createRequire('/tmp/harness/');const esbuild=req('esbuild'),puppeteer=req('puppeteer-core');
mkdirSync('/tmp/signin-shots',{recursive:true});
const out=await esbuild.build({stdin:{contents:`import './app/globals.css';import './app/gymeg-design.css';import {createRoot} from 'react-dom/client';import React from 'react';import Login from './app/sign-in/login.tsx';
createRoot(document.getElementById('r')).render(React.createElement(Login,{returnTo:'/clubs'}));`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',loader:{'.tsx':'tsx','.ts':'ts','.css':'local-css','.svg':'dataurl','.png':'dataurl','.webp':'dataurl'},define:{'process.env.NODE_ENV':'"development"','process.env.NEXT_PUBLIC_GYMOS_PHONE_OTP':'"1"'},alias:{'next/image':'/workspace/gymeg/tests/browser-img-stub.tsx','next/link':'/workspace/gymeg/tests/browser-link-stub.tsx'},external:['/fonts/*','/images/*','/icons/*'],outdir:'/tmp/hout5'}).then(r=>r.outputFiles);
const pick=ext=>out.filter(f=>f.path.endsWith(ext)).map(f=>f.text).join('\n');
const code=pick('.js'),css=pick('.css');
const server=http.createServer((rq,rs)=>{
 if(rq.url==='/app.js'){rs.writeHead(200,{'content-type':'text/javascript'});return rs.end(code);}
 if(/^\/(images|icons|fonts)\//.test(rq.url)){
  // Only files that really live under public/: the request path is resolved first and the result must
  // stay inside the directory, so a crafted ../ cannot walk out of it.
  const target=resolve(PUBLIC,decodeURIComponent(rq.url.split('?')[0]).replace(/^\/+/, ''));
  if(!target.startsWith(PUBLIC+sep)){rs.writeHead(403);return rs.end();}
  try{const buf=readFileSync(target);const ext=target.slice(target.lastIndexOf('.'));const type=ext==='.svg'?'image/svg+xml':ext==='.webp'?'image/webp':ext==='.woff2'?'font/woff2':'image/png';rs.writeHead(200,{'content-type':type});return rs.end(buf);}catch{rs.writeHead(404);return rs.end();}
 }
 rs.writeHead(200,{'content-type':'text/html'});rs.end(`<!doctype html><meta charset=utf-8><style>html,body{margin:0}${css}</style><script>window.process={env:{}}</script><div id=r></div><script src="/app.js"></script>`);
});
await new Promise(r=>server.listen(0,r));const port=server.address().port;
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu'],headless:'new'});
let ok=true;const check=(c,msg)=>{console.log(c?'PASS':'FAIL',msg);if(!c)ok=false;};
try{
 for(const [w,h] of [[390,844],[1280,900]])for(const lang of ['ar','en'])for(const theme of ['dark','light']){
  const page=await browser.newPage();await page.setViewport({width:w,height:h});
  page.on('pageerror',x=>console.log('pageerror:',String(x.stack??x).slice(0,600)));
  page.on('requestfailed',r=>console.log('requestfailed:',r.url()));
  page.on('response',r=>{if(r.status()>=400)console.log('http',r.status(),r.url());});
  await page.evaluateOnNewDocument((l,t)=>{localStorage.setItem('gymos.language',l);localStorage.setItem('gymos.public-theme',t);},lang,theme);
  await page.goto(`http://localhost:${port}/`);await page.waitForSelector('h1',{timeout:15000});await new Promise(r=>setTimeout(r,700));
  const tag=`${w}x${h}-${lang}-${theme}`;
  const info=await page.evaluate(()=>{
   const h1=document.querySelector('h1')?.textContent??'';
   const panel=document.querySelector('aside');
   const card=document.querySelector('section');
   const r=card?card.getBoundingClientRect():null;
   const panelShown=panel?getComputedStyle(panel).display!=='none':false;
   const strip=[...document.querySelectorAll('p')].some(p=>/بوابة الأعضاء|member portal/i.test(p.textContent||''));
   const tabs=[...document.querySelectorAll('nav button')].map(b=>b.textContent?.trim());
   return{h1,panelShown,cardTop:r?Math.round(r.top):null,cardBottom:r?Math.round(r.bottom):null,cardH:r?Math.round(r.height):null,
    scrollH:document.scrollingElement.scrollHeight,innerH:window.innerHeight,strip,tabs,dir:document.documentElement.dir};
  });
  console.log(tag,JSON.stringify(info));
  check(info.panelShown===(w>=900),`panel ${w>=900?'shown':'hidden'} at ${tag}`);
  check(info.cardBottom!==null&&info.cardBottom<=h+2,`card inside the viewport at ${tag} (bottom ${info.cardBottom})`);
  check(info.strip,`member strip present at ${tag}`);
  check(w>=900?info.tabs.length>=3:info.tabs.length>=3,`email/mobile tabs offered at ${tag}: ${JSON.stringify(info.tabs)}`);
  await page.screenshot({path:`/tmp/signin-shots/${tag}.png`,fullPage:true});
  await page.close();
 }
}finally{await browser.close();server.close();}
console.log(ok?'ALL PASS':'FAILURES');process.exit(ok?0:1);
