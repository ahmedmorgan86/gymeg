import {encodeSession,SESSION_COOKIE_MAX_BYTES} from './supabase-session-codec.ts';
import {SESSION_MAX_AGE_SECONDS} from './auth-backend.ts';
import {supabaseServerUrl} from './supabase-server-url.ts';

/**
 * Staff device sign-in mints a session through the Supabase auth admin API.
 *
 * A staff session is a Supabase token pair, not a row this app can create, so a
 * device credential is only useful if the server can obtain a session for its
 * user without the password. That needs the service-role key, which lives in
 * the environment of the host serving the request and never reaches a client.
 *
 * This module fails closed and loudly. With no key it throws instead of
 * returning a weaker session, and the routes answer 503 unconfigured so no
 * device can enrol into a feature that could never sign in.
 *
 * The key is the legacy Supabase service_role JWT. Supabase retires legacy JWT
 * keys in early 2027, so swapping to the new secret key must stay a one-line
 * change here: it is read from one environment variable and used in one place
 * (adminCall). Nothing else in the app reads it.
 */

type MinterConfig={url:string;serviceKey:string};

export class StaffDeviceUnconfigured extends Error{
 constructor(){super('SUPABASE_SERVICE_ROLE_KEY is not set: staff device sign-in is disabled');this.name='StaffDeviceUnconfigured';}
}

/** The admin credentials this process holds, or null when it holds none. */
export function staffDeviceMinterConfig(env:NodeJS.ProcessEnv=process.env):MinterConfig|null{
 const url=supabaseServerUrl(env)??undefined;
 const serviceKey=env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!serviceKey)return null;
 return{url,serviceKey};
}

/** Loud refusal: logged once per request, never a silent fallback. */
export function requireStaffDeviceMinter():MinterConfig{
 const config=staffDeviceMinterConfig();
 if(!config){
  console.error(JSON.stringify({evt:'staff_device_unconfigured',detail:'SUPABASE_SERVICE_ROLE_KEY missing; refusing to mint a weaker session'}));
  throw new StaffDeviceUnconfigured();
 }
 return config;
}

type AdminResult={ok:true;json:Record<string,unknown>}|{ok:false;status:number};

async function adminCall(config:MinterConfig,path:string,init:{method?:string;body?:unknown}={}):Promise<AdminResult>{
 try{
  const response=await fetch(config.url+'/auth/v1'+path,{
   method:init.method??(init.body!==undefined?'POST':'GET'),
   headers:{apikey:config.serviceKey,authorization:'Bearer '+config.serviceKey,'content-type':'application/json'},
   body:init.body!==undefined?JSON.stringify(init.body):undefined,
   cache:'no-store',
   signal:AbortSignal.timeout(10000),
  });
  const json=(await response.json().catch(()=>null)) as Record<string,unknown>|null;
  if(response.ok)return{ok:true,json:json??{}};
  console.error(JSON.stringify({evt:'staff_device_admin',path,status:response.status}));
  return{ok:false,status:response.status};
 }catch{
  console.error(JSON.stringify({evt:'staff_device_admin',path,status:0}));
  return{ok:false,status:0};
 }
}

export type MintedStaffSession={cookieValue:string};

/**
 * One fresh session for this user, minted server-side: an admin magic-link token
 * is generated and redeemed immediately, so the returned pair is a session
 * family of its own that no other client is holding. Returns null when the auth
 * server refuses; throws StaffDeviceUnconfigured when this process has no key.
 */
export async function mintStaffSession(email:string):Promise<MintedStaffSession|null>{
 const config=requireStaffDeviceMinter();
 const link=await adminCall(config,'/admin/generate_link',{body:{type:'magiclink',email}});
 if(!link.ok)return null;
 // GoTrue returns the one-time token at the top level of the generate_link answer
 // (alongside action_link, email_otp and verification_type). Older servers nested it
 // under properties, so that shape is still accepted, but reading only properties
 // made every mint fail on the current server and answered 503 to a valid device.
 const top=link.json.hashed_token;
 const properties=link.json.properties as Record<string,unknown>|undefined;
 const hashed=typeof top==='string'?top:(typeof properties?.hashed_token==='string'?properties.hashed_token:null);
 if(!hashed)return null;
 const verified=await adminCall(config,'/verify',{body:{type:'magiclink',token_hash:hashed}});
 if(!verified.ok)return null;
 const access=verified.json.access_token,refresh=verified.json.refresh_token;
 if(typeof access!=='string'||typeof refresh!=='string')return null;
 const cookieValue=encodeSession(access,refresh);
 // Same budget as the browser cookie: a truncated pair is an unverifiable cookie.
 if(cookieValue.length>SESSION_COOKIE_MAX_BYTES)return null;
 return{cookieValue};
}

/** The Set-Cookie parts the shells copy into their WebView, matching the handoff exchange. */
export function staffSessionCookieParts(cookieValue:string):string[]{
 const parts=[`gymos_session=${cookieValue}`,'Path=/','HttpOnly','SameSite=Lax',`Max-Age=${SESSION_MAX_AGE_SECONDS}`];
 if(process.env.NODE_ENV==='production')parts.push('Secure');
 return parts;
}
