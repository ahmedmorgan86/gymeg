// Records, at build time, which client chunks each route needs, so the public layout can preload
// them in the served HTML.
//
// Why: Next emits a route's own client chunks only after the router boots. Measured on the live
// build (390x844, 400 kbps, 400 ms latency, 4x CPU, cold cache) the framework chunks finished at
// 8.7 s and the page's own 41 KB of chunks were requested only at 8.96 s, so the load event waited
// for a download that could have run beside the framework instead of after it.
//
// `.next/app-build-manifest.json` exists only at build time (Next does not copy it into the
// standalone output), so the map is written into public/ and read from there at request time.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';

const root=process.cwd();
const manifestPath=join(root,'.next','app-build-manifest.json');
const outPath=join(root,'public','_perf','page-chunks.json');

if(!existsSync(manifestPath)){
  console.log('record-page-chunks: no app-build-manifest.json (not an app-router build?), nothing recorded');
  process.exit(0);
}

const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
const map={};
for(const [key,files] of Object.entries(manifest.pages??{})){
  if(!Array.isArray(files))continue;
  // "/page" -> "/", "/pricing/page" -> "/pricing"; layout entries ("/layout") are already in the HTML.
  const route=key.replace(/\/page$/,'')||'/';
  if(!key.endsWith('/page'))continue;
  map[route]=files.filter(file=>file.endsWith('.js')).map(file=>`/_next/${file.replace(/^\.?\/?/,'')}`);
}
mkdirSync(dirname(outPath),{recursive:true});
writeFileSync(outPath,JSON.stringify(map));
console.log(`record-page-chunks: ${Object.keys(map).length} routes recorded`);
