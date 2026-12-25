// The cache name comes from the build the server is serving, never a number someone has to remember
// to bump. A literal name keeps one shell forever: on 24 December a stale shell in a fixed cache
// served an old bundle, section navigation did nothing and "try again" re-rendered the same dead
// state, until the cache was cleared by hand. Until the build id is known the name is per-install,
// so two tabs of different builds never share a shell.
const CACHE_PREFIX='gymos-shell-';
// sw.js is byte-identical from one build to the next, so a deploy installs no new worker and
// `activate` never runs a second time: a name memoised for the life of the worker keeps the first
// build's cache and every later build leaves its own behind (measured on 25 December: a browser sat
// on gymos-shell-a8965b87… after two more deploys). The name is read from the server again instead,
// at most once a minute, and the caches are swept on navigation rather than only on activate.
let cacheNameValue='',cacheNameAt=0;
async function cacheName(){
  if(cacheNameValue&&Date.now()-cacheNameAt<60000)return cacheNameValue;
  try{const r=await fetch('/api/version',{cache:'no-store'});const b=await r.json();const id=typeof b?.build==='string'?b.build.replace(/[^A-Za-z0-9_-]/g,'').slice(0,40):'';if(id){cacheNameValue=CACHE_PREFIX+id;cacheNameAt=Date.now();return cacheNameValue;}}catch{}
  return cacheNameValue||CACHE_PREFIX+'install-'+Date.now().toString(36);
}
// Drop every shell cache that is not the build the server is serving now.
async function prune(){try{const keep=await cacheName();for(const name of await caches.keys())if(name.startsWith(CACHE_PREFIX)&&name!==keep)await caches.delete(name);}catch{}}
const local=['localhost','127.0.0.1'].includes(self.location.hostname);
// Download QR images can change independently of the offline workspace shell.
const downloadQr=url=>url.pathname.startsWith('/downloads/')&&url.pathname.endsWith('-qr.png');
const asset=url=>!downloadQr(url)&&(url.pathname.startsWith('/voices/nabra/')||/\.(?:js|mjs|css|woff2|woff|ttf|svg|png)$/.test(url.pathname)||(local&&(/\.(?:ts|tsx)$/.test(url.pathname)||url.pathname.startsWith('/@'))));
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{await prune();await self.clients.claim();})()));
async function shell(response){return response.ok&&response.headers.get('content-type')?.includes('text/html')&&(await response.clone().text()).includes('name="gymos-offline-shell"');}
self.addEventListener('message',event=>{if(event.data?.type!=='PREPARE')return;event.waitUntil((async()=>{try{const cache=await caches.open(await cacheName()),root=await fetch('/?workspace=1',{credentials:'same-origin',cache:'no-store'});if(!await shell(root))throw Error('shell');const html=await root.clone().text();const queue=[...(event.data.urls??[]),...Array.from(html.matchAll(/(?:src|href)=["']([^"']+)["']/g),m=>new URL(m[1],self.location.origin).href)],seen=new Set();let failures=0;
 while(queue.length&&seen.size<500){const value=queue.shift();try{const url=new URL(value,self.location.origin);if(url.origin!==self.location.origin||!asset(url)||seen.has(url.href))continue;seen.add(url.href);const response=await fetch(url.href,{cache:'no-store'});if(!response.ok){failures++;continue;}if(/\.(?:js|mjs|ts|tsx)$/.test(url.pathname)){const text=await response.clone().text();for(const match of text.matchAll(/\b(?:from\s*|import\s*\(?)["']([^"']+)["']/g))if(match[1].startsWith('.')||match[1].startsWith('/'))queue.push(new URL(match[1],url).href);}if(/\.css$/.test(url.pathname)){const text=await response.clone().text();for(const m of text.matchAll(/url\([\"']?([^\)\"']+)[\"']?\)/g))if(!m[1].startsWith('data:'))queue.push(new URL(m[1],url).href);}await cache.put(url.href,response);}catch{failures++;}}
 const ok=failures===0&&queue.length===0;if(ok){await cache.put('/?workspace=1',root);for(const name of await caches.keys())if(name.startsWith(CACHE_PREFIX)&&name!==await cacheName())await caches.delete(name);}event.ports[0]?.postMessage({ok,count:seen.size});}catch{event.ports[0]?.postMessage({ok:false});}})());});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.includes('chatgpt')||url.pathname==='/callback')return;
 if(event.request.mode==='navigate'){event.waitUntil(prune());}
 if(event.request.mode==='navigate'&&url.pathname==='/'&&url.searchParams.getAll('workspace').length===1&&url.searchParams.get('workspace')==='1'){event.respondWith((async()=>{try{return await fetch(event.request);}catch{return await caches.match('/?workspace=1')??new Response('Open GymEG once while online to prepare offline attendance.',{status:503});}})());return;}
 if(asset(url)){event.respondWith((async()=>{const cache=await caches.open(await cacheName()),cached=await cache.match(event.request)??await caches.match(event.request);if(cached&&!local)return cached;try{const response=await fetch(event.request);if(response.ok)await cache.put(event.request,response.clone());return response;}catch{if(cached)return cached;throw Error('Offline asset unavailable');}})());}
});

// Push notifications must display a user-visible alert; payloads never include chat text.
function gymegPushData(event){try{return event.data?event.data.json():{};}catch{return {};}}
function gymegSafePath(value){try{const url=new URL(value||'/clubs',self.location.origin);return url.origin===self.location.origin&&['/clubs','/member'].includes(url.pathname)?url.pathname:'/clubs';}catch{return '/clubs';}}
self.addEventListener('push',event=>{const data=gymegPushData(event),path=gymegSafePath(data.url);const member=path==='/member';const title=typeof data.title==='string'&&data.title.length<=80?data.title:'GymEG';const body=typeof data.body==='string'&&data.body.length<=180?data.body:'وصلتك رسالة جديدة من ناديك / You have a new club message.';event.waitUntil(self.registration.showNotification(title,{body,icon:member?'/icons/members-192.png':'/icons/icon-192.png',badge:'/icons/icon-48.png',tag:typeof data.tag==='string'?data.tag:'gymeg-message',renotify:false,data:{url:path}}));});
self.addEventListener('notificationclick',event=>{event.notification.close();const path=gymegSafePath(event.notification.data?.url);event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{const target=new URL(path,self.location.origin);const existing=clients.find(client=>{try{const current=new URL(client.url);return current.origin===target.origin&&(current.pathname===path||current.pathname.startsWith(path+'/'));}catch{return false;}});if(existing){await existing.focus();return;}await self.clients.openWindow(target.href);}));});