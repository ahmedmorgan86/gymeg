// #1155: the REAL server-workspace (with the seed fix) over a REAL entity-layout database.
// Only the connection is redirected to PGlite; getPool is the single seam, so `db`, withScope,
// postgresSQL and every read path stay the production code.
import './commercial-loader.mjs';
process.env.GYMOS_DATA_BACKEND='postgres';
process.env.NODE_ENV='test';
for(const flag of ['GYMOS_TODAY_VISITS','GYMOS_LAST_VISITS','GYMOS_OPEN_VISITS','GYMOS_MEMBER_SUMMARIES','GYMOS_VISIT_TREND','GYMOS_QUOTA_ISSUES'])process.env[flag]='1';
import {registerHooks} from 'node:module';
registerHooks({
  resolve(specifier,context,next){
    if(specifier==='next/headers')return{url:'data:text/javascript,export const cookies=async()=>({get:(n)=>n==="gymos-space"&&globalThis.__qaOwner?{value:globalThis.__qaOwner}:undefined});',shortCircuit:true};
    return next(specifier,context);
  },
  load(url,context,next){
    if(url.endsWith('/app/lib/database.ts')){
      const real=next(url,context);let src=String(real.source);
      const marker='export function getPool(){';
      if(!src.includes(marker))throw new Error('database.ts getPool marker missing - loader needs updating');
      src=src.replace(marker,'export function getPool(){return globalThis.__pgPool;}function __realGetPool(){');
      return{...real,source:src};
    }
    if(url.endsWith('/app/chatgpt-auth.ts'))return{format:'module',shortCircuit:true,source:'export const getChatGPTUser=async()=>globalThis.__qaUser;'};
    return next(url,context);
  }
});
