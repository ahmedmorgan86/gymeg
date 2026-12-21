// Forwarded host/proto headers are attacker-controlled unless a trusted proxy
// rewrites them. Only the request target and explicit operator settings are
// accepted as evidence of origin; see GYMEG_TRUSTED_ORIGINS in the deploy guide.
//
// request.url is not always the public address: a standalone build behind a
// reverse proxy reports its internal bind address (http://0.0.0.0:3000), and a
// deployment reached through another hostname reports that hostname. So the
// operator-set site URL and allowlist are also accepted, in their apex and www
// forms.
function configuredOrigins(){
 const values=[process.env.GYMEG_TRUSTED_ORIGINS??'',process.env.NEXT_PUBLIC_SITE_URL??''];
 const origins:string[]=[];
 for(const value of values)for(const entry of value.split(',').map((item)=>item.trim()).filter(Boolean)){
  let url:URL;try{url=new URL(entry);}catch{continue;}
  if(url.protocol!=='https:')continue;
  origins.push(url.origin);
  const host=url.hostname.startsWith('www.')?url.hostname.slice(4):'www.'+url.hostname;
  origins.push('https://'+host+(url.port?':'+url.port:''));
 }
 return origins;
}
export function sameOrigin(request:Request){
 const origin=request.headers.get('origin');if(!origin||origin==='null')return false;
 const target=new URL(request.url).origin;if(origin===target)return true;
 return configuredOrigins().includes(origin);
}
const isIpAddress=(value:string)=>/^[a-fA-F0-9:.]{1,64}$/.test(value);

// Rate limiting must never trust a header the caller can rotate. Platforms may
// opt in explicitly by setting GYMEG_TRUST_PROXY_IP=1 after verifying that their
// edge sets the header read here on every request.
//
// The header choice is the whole control. cf-connecting-ip is written by
// Cloudflare at the edge and overwritten on every request, so a client cannot
// choose it. x-vercel-forwarded-for is NOT set by this origin's chain, so on a
// non-Vercel deployment it is simply a header the caller sends - reading it
// first let a client pick its own rate-limit bucket. The first x-forwarded-for
// element is the same problem: it is whatever the client sent, and only the
// entries the proxy appends after it are trustworthy, so the last hop is used
// when there is no cf-connecting-ip.
/** Which key the auth rate limiter is using: the client address, or one bucket for everyone.
 *  A deployment that set GYMEG_TRUST_PROXY_IP to anything other than '1' - "true", "yes", "on" -
 *  falls into the second case silently, and then 30 failed sign-ins in fifteen minutes refuse
 *  sign-in for the whole site. Published on /api/health so a wrong value is visible from outside
 *  instead of only in the code. */
export function rateLimitKeyMode():'ip'|'global'{
 return process.env.GYMEG_TRUST_PROXY_IP==='1'?'ip':'global';
}

// Said once per process, loudly, because the failure it prevents is silent: a value that looks
// true but is not exactly '1' turns a per-client limit into a global one.
{
 const trustFlag=process.env.GYMEG_TRUST_PROXY_IP;
 if(trustFlag!==undefined&&trustFlag!==''&&trustFlag!=='1'){
  console.warn(`[gymeg-rate-limit] GYMEG_TRUST_PROXY_IP is "${trustFlag}", not "1": the client address is not trusted, every caller shares one rate-limit bucket, and thirty failed sign-ins in fifteen minutes will refuse sign-in for everyone. Set it to exactly 1.`);
 }
}

export function requestClientIp(request:Request){
 if(process.env.GYMEG_TRUST_PROXY_IP!=='1')return 'unknown';
 const cloudflare=request.headers.get('cf-connecting-ip')?.trim();
 if(cloudflare&&isIpAddress(cloudflare))return cloudflare;
 const forwarded=request.headers.get('x-forwarded-for');
 if(forwarded){
  const hops=forwarded.split(',').map(h=>h.trim()).filter(Boolean);
  const last=hops[hops.length-1];
  if(last&&isIpAddress(last))return last;
 }
 return 'unknown';
}
