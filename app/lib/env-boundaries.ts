const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const value=(env:Record<string,string|undefined>,name:string)=>env[name]?.trim()||'';

export function validateEnvironment(env:Record<string,string|undefined>):{errors:string[];checks:string[]}{
  const errors:string[]=[];
  const checks:string[]=[];
  const enabled=(name:string)=>value(env,name)==='1';
  const get=(name:string)=>value(env,name);

  const owner=get('GYMOS_PLATFORM_OWNER_ACCOUNT_ID');
  if(owner&&!uuid.test(owner))errors.push('GYMOS_PLATFORM_OWNER_ACCOUNT_ID must be a canonical UUID or be left unset');
  else checks.push(`platform owner binding: ${owner?'valid UUID':'absent (no platform owner)'}`);

  const intent=get('PAYMENT_INTENT_SECRET');
  const webhook=get('PAYMOB_HMAC_SECRET')||get('PAYMENT_WEBHOOK_SECRET');
  const payments=enabled('GYMOS_PAYMENTS')||enabled('NEXT_PUBLIC_GYMOS_PAYMENTS');
  if(payments){
    if(!intent)errors.push('PAYMENT_INTENT_SECRET is required when payments are enabled');
    if(!webhook)errors.push('PAYMOB_HMAC_SECRET or PAYMENT_WEBHOOK_SECRET is required when payments are enabled');
    checks.push(`payment secrets: intent ${intent?'present':'MISSING'}, webhook ${webhook?'present':'MISSING'}`);
  }

  for(const shared of ['SESSION_SECRET','AUTH_SECRET','CRON_SECRET']){
    const other=get(shared);
    if(intent&&other&&intent===other)errors.push(`PAYMENT_INTENT_SECRET must not equal ${shared}`);
    if(webhook&&other&&webhook===other)errors.push(`Payment webhook secret must not equal ${shared}`);
  }
  checks.push('payment secrets are distinct from session/auth/cron secrets');

  const origins=get('GYMEG_TRUSTED_ORIGINS');
  if(origins)for(const origin of origins.split(',').map((item)=>item.trim()).filter(Boolean))
    if(!/^https:\/\//i.test(origin))errors.push(`GYMEG_TRUSTED_ORIGINS entries must be HTTPS: ${origin}`);
  checks.push('trusted origins: HTTPS only');

  return{errors,checks};
}
