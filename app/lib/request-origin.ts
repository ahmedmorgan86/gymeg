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
// Rate limiting must never trust a header the caller can rotate. Platforms may
// opt in explicitly by setting GYMEG_TRUST_PROXY_IP=1 after verifying that their
// edge replaces x-vercel-forwarded-for / x-forwarded-for on every request.
export function requestClientIp(request:Request){
 if(process.env.GYMEG_TRUST_PROXY_IP!=='1')return 'unknown';
 const value=request.headers.get('x-vercel-forwarded-for')??request.headers.get('x-forwarded-for')??'unknown';
 const ip=value.split(',')[0]!.trim();
 return /^[a-fA-F0-9:.]{1,64}$/.test(ip)?ip:'unknown';
}
