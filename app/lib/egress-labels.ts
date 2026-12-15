/**
 * The names the egress meter is allowed to write, and the two facts that make a row actionable.
 *
 * A club must not be able to invent labels: the set is closed, and anything outside it lands in
 * `other:<path>` truncated, so the table stays short enough to sum by hand. Alongside the route,
 * two facts decide what a row means and neither can be recovered afterwards:
 *
 *  - the client build, because an old client and a new one behave differently and a total that
 *    mixes them hides the fix;
 *  - whether the request came from a timer or from a person. Seven requests a minute overnight
 *    with 154 KB each is a timer, and without this flag we would see the route and still not
 *    the trigger.
 *
 * Both are reported by the client in request headers, and both default to `unknown` rather than
 * being guessed, because a guessed trigger is worse than a missing one.
 */
export const EGRESS_ROUTES=[
  'member-portal:full','member-portal:status','member-portal:revision',
  'workspace:full','workspace:since','workspace:write',
  'presence','health','club-logo',
  'cron:whatsapp','backup:export','backup:restore',
] as const;
export type EgressRoute=typeof EGRESS_ROUTES[number];
const KNOWN=new Set<string>(EGRESS_ROUTES);

/** A label from the closed set, or `other:<path>` so nothing is ever lost or invented. */
export function egressRoute(route:string,path?:string|null):string{
  if(KNOWN.has(route))return route;
  const trimmed=(path??'').split('?')[0].replace(/^\/api\//,'').slice(0,60);
  return 'other:'+(trimmed||'unknown');
}

/** `timer` or `user`, as the client said; anything else is `unknown`, never assumed. */
export function triggerOf(header:string|null|undefined):'timer'|'user'|'unknown'{
  const value=(header??'').trim().toLowerCase();
  if(value==='timer'||value==='user')return value;
  return 'unknown';
}

/** The build the client is running, short enough to group by and long enough to tell apart. */
export function buildOf(header:string|null|undefined):string{
  const value=(header??'').trim();
  if(!value)return 'unknown';
  return /^[0-9a-f]{7,40}$/i.test(value)?value.slice(0,12):'unknown';
}

/** Read the two client facts off a request, tolerating a request that is not there. */
export function clientFacts(request:{headers?:{get(name:string):string|null}}|null|undefined){
  const get=(name:string)=>{try{return request?.headers?.get(name)??null;}catch{return null;}};
  return {build:buildOf(get('x-gymos-build')),trigger:triggerOf(get('x-gymos-poll'))};
}
