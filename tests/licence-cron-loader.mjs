// Loads the real licence-reminders cron route with its database, workspace, push
// and clock dependencies replaced by in-test fakes, so the route's own paging and
// claim logic runs against a real Postgres engine (PGlite) instead of a stub.
import {registerHooks} from 'node:module';
import './commercial-loader.mjs';

registerHooks({
  load(url, context, next) {
    if (url.endsWith('/app/lib/database.ts')) return {format: 'module', shortCircuit: true, source: 'export const getPool=()=>globalThis.__licPool;'};
    if (url.endsWith('/app/lib/server-workspace.ts')) return {format: 'module', shortCircuit: true, source: `export const reply=(data,status=200)=>Response.json(data,{status});
export const readSpaceCore=async(owner)=>{const value=globalThis.__licRead(owner);if(value instanceof Error)throw value;return value;};`};
    if (url.endsWith('/app/lib/web-push.ts')) return {format: 'module', shortCircuit: true, source: `export const sendCommunityPush=async(owner,branch,...rest)=>{globalThis.__licSends.push({owner,branch,rest});return globalThis.__licSend(owner,branch);};`};
    if (url.endsWith('/app/lib/cron-heartbeat.ts')) return {format: 'module', shortCircuit: true, source: 'export const cronRunStart=async()=>{};export const cronRunFinish=async(...a)=>{globalThis.__licFinish=a;};export const cronSource=()=>"test";'};
    if (url.endsWith('/app/lib/cron-auth.ts')) return {format: 'module', shortCircuit: true, source: 'export const cronAuthorized=async()=>true;'};
    if (url.endsWith('/app/lib/domain.ts')) return {format: 'module', shortCircuit: true, source: 'export const dayAt=()=>globalThis.__licToday;'};
    return next(url, context);
  },
});
