const pages=['/','/features','/pricing','/en/features','/en/pricing','/en/about','/en/downloads','/demo','/terms','/en/terms','/privacy','/en/privacy','/status','/support-login','/clubs','/sign-in'];
for(const path of pages){
  try{
    const r=await fetch('https://gymeg.com'+path,{redirect:'manual'});
    const html=await r.text();
    const robots=(html.match(/<meta[^>]+name="robots"[^>]*>/i)||[''])[0];
    const noindex=/noindex/i.test(robots);
    console.log('SEO', path, r.status, noindex?'NOINDEX':'indexable', robots.slice(0,60).replace(/\s+/g,' '));
  }catch(e){console.log('SEO', path, 'ERR', e.message.slice(0,40));}
}
for(const path of ['/','/en/about']){
  const r=await fetch('https://gymeg.com'+path);
  const cc=r.headers.get('cache-control'), age=r.headers.get('age'), xc=r.headers.get('x-vercel-cache'), cf=r.headers.get('cf-cache-status');
  console.log('CACHE', path, JSON.stringify({cacheControl:cc,age,xVercelCache:xc,cfCacheStatus:cf}));
}
