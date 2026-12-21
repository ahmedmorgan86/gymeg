// Integration-only resolution for the phone sign-in route.
//
// The real route runs; only the three edges it cannot own in a test are
// replaced: the auth provider, the origin check and the database pool. The
// pool is a fake that records every statement, which is enough to prove the
// attempt row is written before the provider is called.
import {registerHooks} from 'node:module';
import './commercial-loader.mjs';

registerHooks({
  load(url, context, next) {
    if (url.endsWith('/app/lib/auth.ts'))
      return {format: 'module', shortCircuit: true, source: 'export const serverAuth=async()=>({auth:globalThis.__otpAuth});'};
    if (url.endsWith('/app/lib/server-workspace.ts'))
      return {format: 'module', shortCircuit: true, source: 'export const sameOrigin=()=>globalThis.__otpSameOrigin!==false;'};
    if (url.endsWith('/app/lib/database.ts'))
      return {format: 'module', shortCircuit: true, source: 'export const getPool=()=>globalThis.__otpPool;'};
    return next(url, context);
  },
});
