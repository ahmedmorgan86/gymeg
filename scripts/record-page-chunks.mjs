// Records, at build time, which client chunks each public route needs, so the public layout can
// preload them in the served HTML.
//
// Why: Next requests a route's own client chunks only after the router boots. Measured on the
// serving build (390x844, 400 kbps, 400 ms latency, 4x CPU, cold cache) the framework chunks
// finished at 8.7 s and the page's own 41 KB were requested only at 8.96 s, ending at 10.3 s, so
// the load event waited for a download that could have run beside the framework instead of after
// it.
//
// Next 16 does not emit `.next/app-build-manifest.json` (checked in next@16.4.6), so the source is
// the per-route client reference manifest Next writes for the app router, which lists the chunks
// of every client module the route uses. The map is written into public/ because the standalone
// output that serves production does not carry `.next/server/**` paths the layout could read.
//
// This script must never fail a build: a missing or unreadable manifest means "no preloads", not
// "no deploy", so everything is guarded and the process always exits 0.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {join,relative} from 'node:path';

const root=process.cwd();
const appDir=join(root,'.next','server','app');
const outPath=join(root,'public','_perf','page-chunks.json');
const SUFFIX='_client-reference-manifest.js';

function walk(dir,out){
  let entries;
  try{entries=readdirSync(dir,{withFileTypes:true});}catch{return out;}
  for(const entry of entries){
    const full=join(dir,entry.name);
    if(entry.isDirectory())walk(full,out);
    else if(entry.name.endsWith(SUFFIX))out.push(full);
  }
  return out;
}

function chunksOf(file){
  const text=readFileSync(file,'utf8');
  const found=text.match(/static\/chunks\/[A-Za-z0-9._~-]+\.js/g)??[];
  return [...new Set(found)].map(chunk=>`/_next/${chunk}`);
}

try{
  if(!existsSync(appDir)){
    console.log('record-page-chunks: no app router output, nothing recorded');
    process.exit(0);
  }
  const map={};
  for(const file of walk(appDir,[])){
    // "page_client-reference-manifest.js" -> "/", "pricing/page_..." -> "/pricing"
    const segment=relative(appDir,file).split('\\').join('/').replace(new RegExp(`${SUFFIX}$`),'');
    if(segment!=='page'&&!segment.endsWith('/page'))continue;
    const route=segment==='page'?'/':'/'+segment.slice(0,-'/page'.length);
    const chunks=chunksOf(file);
    if(chunks.length)map[route]=chunks;
  }
  mkdirSync(join(root,'public','_perf'),{recursive:true});
  writeFileSync(outPath,JSON.stringify(map));
  console.log(`record-page-chunks: ${Object.keys(map).length} routes recorded`);
}catch(error){
  console.log(`record-page-chunks: skipped (${error&&error.message})`);
}
process.exit(0);
