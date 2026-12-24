/**
 * A deploy under an open tab (2026-12-22, React #419 on `/`).
 *
 * A tab keeps the build it was served: its chunk names, its RSC tree, its document. When the
 * server is already on a newer build, the boundary that carries the page cannot finish, React
 * logs the recoverable #419 and paints the page from the client instead - a full re-render of an
 * old document. The answer is not to silence that error: it is to notice the build changed and
 * load the page once more, on the build that is live.
 *
 * The rule that matters: reload only on a definite answer. Both builds known, they differ, and
 * this tab has not already reloaded for that build. A failed, blocked or cached read of the live
 * build is unknown, and unknown never reloads - a reload loop is worse than the error it was
 * trying to fix.
 */
import {isChunkFailure} from './chunk-reload.ts';

/** Where a tab remembers the build it last reloaded for. */
export const BUILD_RELOAD_KEY='gymos.build-reload';

/**
 * The failures a build that changed under an open tab produces: React's hydration family
 * (#418, #419, #421, #423, #425) and a chunk the new build no longer has.
 */
const BUILD_FAILURE=/Minified React error #(418|419|421|423|425)|Hydration failed|server could not finish this Suspense boundary/i;

const normalise=(value:string|null|undefined)=>String(value??'').trim().toLowerCase();

export function isBuildFailure(message:string|null|undefined){
  const text=String(message??'');
  if(!text)return false;
  return BUILD_FAILURE.test(text)||isChunkFailure({message:text});
}

export function shouldReloadForBuild(input:{served:string|null|undefined;live:string|null|undefined;lastReloaded:string|null|undefined}){
  const served=normalise(input.served);
  const live=normalise(input.live);
  if(!served||!live)return false; // no answer is not a mismatch
  if(served===live)return false; // the tab is already on the live build
  return normalise(input.lastReloaded)!==live; // one reload per build, per tab
}

export type TabStore={getItem(key:string):string|null;setItem(key:string,value:string):void};

/** What the server answers now. Null when it cannot be read: that is unknown, never different. */
export async function readLiveBuild():Promise<string|null>{
  try{
    const response=await fetch('/api/version',{cache:'no-store'});
    if(!response.ok)return null;
    const body=await response.json() as {build?:unknown};
    return typeof body.build==='string'?body.build:null;
  }catch{
    return null;
  }
}

function tabStore():TabStore|null{
  try{
    return typeof sessionStorage==='undefined'?null:sessionStorage;
  }catch{
    return null;
  }
}

export type BuildCheck='reloaded'|'same'|'unknown'|'already';

/**
 * Load the live build once, if this tab is on a build the server no longer serves.
 * `live` may be passed in when the caller already read it, so one page load makes one request.
 */
export async function reloadIfBuildChanged(
  served:string|null|undefined,
  options:{live?:string|null;readLive?:()=>Promise<string|null>;store?:TabStore|null;reload?:()=>void;beforeReload?:()=>Promise<void>}={},
):Promise<{status:BuildCheck;live:string|null}>{
  const store=options.store??tabStore();
  if(!store)return {status:'unknown',live:null};
  let lastReloaded:string|null=null;
  try{
    lastReloaded=store.getItem(BUILD_RELOAD_KEY);
  }catch{
    return {status:'unknown',live:null};
  }
  const live=options.live!==undefined?options.live:await (options.readLive??readLiveBuild)();
  if(!live)return {status:'unknown',live:null};
  if(!normalise(served))return {status:'unknown',live};
  if(!shouldReloadForBuild({served,live,lastReloaded}))return {status:normalise(served)===normalise(live)?'same':'already',live};
  // The worker is asked for its new version first, so the reload lands on the build that was just
  // published instead of the shell this tab is still holding (24 December). Bounded inside the
  // callback: a worker that never answers must not hold the reload.
  if(options.beforeReload){try{await options.beforeReload();}catch{/* reload anyway */}}
  // The stamp is written before the reload: a build that stays broken must not reload forever.
  try{
    store.setItem(BUILD_RELOAD_KEY,live);
  }catch{
    return {status:'unknown',live};
  }
  (options.reload??(()=>location.reload()))();
  return {status:'reloaded',live};
}
