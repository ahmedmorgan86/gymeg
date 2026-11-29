import {cpSync,existsSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const build=resolve(root,'.next');
const standalone=resolve(build,'standalone');
const server=resolve(standalone,'server.js');

if(!existsSync(server)){
  console.error('Standalone build missing. Run npm run build first.');
  process.exit(1);
}

// Next emits a standalone dependency tree but leaves static assets outside it.
// Copy them onto the deployable tree so `node .next/standalone/server.js` works
// without the Next CLI (which warns when output: "standalone" is configured).
for(const [from,to] of [
  [resolve(build,'static'),resolve(standalone,'.next','static')],
  [resolve(root,'public'),resolve(standalone,'public')],
]){
  if(!existsSync(from))continue;
  mkdirSync(dirname(to),{recursive:true});
  cpSync(from,to,{recursive:true,force:true});
}

const child=spawn(process.execPath,[server],{
  cwd:standalone,
  env:{...process.env,HOSTNAME:process.env.HOSTNAME||'0.0.0.0',PORT:process.env.PORT||'3000'},
  stdio:'inherit',
});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',(code,signal)=>process.exit(code??(signal?1:0)));
