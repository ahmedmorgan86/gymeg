/**
 * The beacon that runs in <head>, before any bundle.
 *
 * Everything that went wrong on 24 December happened before React could mount: a slow
 * /api/version, a workspace request that never left the browser, a splash that said the data was
 * not replaced while the request had not failed yet. The reporter in the root layout cannot see
 * any of that - it is part of the bundle that had not loaded. This script is inline in <head>, so
 * it is the only thing certainly running.
 *
 * It sends the shape the reporter already sends (screen, message, stack, kind, lang) to the same
 * route, so the board needs no new field and no migration. The context travels inside `stack`,
 * which the route stores: the build that served the document, whether a service worker controls
 * the page, the cache names it found, how long /api/version and /api/workspace took, and whether
 * the document is still on the splash after nine seconds. No user data, no club data, no ids.
 */
const SCRIPT = String.raw`
(function(){
try{
var w=window,d=document;
var B=__BUILD__;
var boot=w.__gymegBoot={build:B,ready:false,slow:false,errors:[],sent:[]};
function ms(name){
  try{var list=performance.getEntriesByType('resource')||[];for(var i=0;i<list.length;i++){if(list[i].name.indexOf(name)>=0)return Math.round(list[i].duration);}}catch(e){}
  return -1;
}
function withCaches(done){
  var settled=false;
  function finish(v){if(settled)return;settled=true;done(v);}
  try{
    if(!(w.caches&&w.caches.keys))return finish('unsupported');
    setTimeout(function(){finish(boot.caches||'pending');},600);
    w.caches.keys().then(function(k){boot.caches=(k||[]).join('|')||'none';finish(boot.caches);},function(){finish('error');});
  }catch(e){finish('error');}
}
function send(kind,message,stack){
  try{
    var body=String(message==null?'':message).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]+/g,' ').trim().slice(0,300);
    if(!body)return;
    var key=kind+'\u0000'+body;
    if(boot.sent.indexOf(key)>=0)return;
    boot.sent.push(key);
    boot.errors.push({message:body,kind:kind,at:Date.now()});
    withCaches(function(names){
      try{
        var sw='unsupported';
        try{sw=navigator.serviceWorker?(navigator.serviceWorker.controller?'controlled':'none'):'unsupported';}catch(e){}
        var context='build='+B+' sw='+sw+' caches='+names+' version='+ms('/api/version')+'ms workspace='+ms('/api/workspace')+'ms ready='+d.readyState+' slow='+(boot.slow?'1':'0')+' t='+Math.round((w.performance&&performance.now?performance.now():0));
        fetch('/api/errors',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({
          screen:String(location.pathname||'/').slice(0,120),
          message:body,
          stack:String(context+'\n'+String(stack==null?'':stack)).slice(0,2000),
          kind:kind,
          lang:(d.documentElement&&d.documentElement.lang)==='en'?'en':'ar'
        })})['catch'](function(){});
      }catch(e){}
    });
  }catch(e){}
}
w.__gymegBootSend=send;
w.addEventListener('error',function(e){
  try{
    var f=String((e&&e.filename)||'');
    if(f.indexOf('chrome-extension://')===0||f.indexOf('moz-extension://')===0||f.indexOf('safari-extension://')===0)return;
    var err=e&&e.error;
    send('error',(err&&err.message)||(e&&e.message),(err&&err.stack)||'');
  }catch(x){}
},true);
w.addEventListener('unhandledrejection',function(e){
  try{
    var r=e&&e.reason;
    if(typeof r==='string')send('rejection',r,'');
    else send('rejection',r&&r.message,r&&r.stack);
  }catch(x){}
});
// A boot that never finishes is a defect even when nothing throws: nine seconds on the splash is
// longer than the ten-second budget the screen itself uses, so this fires only after the person
// has already been told something is wrong.
// A server-rendered page (public site, sign-in) carries its <main> in the HTML the browser already
// has: there is no bundle to wait for, so it can never be stuck on a splash. Console routes render
// client-side and have no <main> until the bundle mounts, which is the failure this beacon exists
// for. Gating on .loading-page would have gone blind instead: the splash is rendered by the same
// bundle that fails to arrive. The wait counts from first contentful paint, not from this script,
// so a slow network is not reported as a stuck screen.
function armSplashCheck(){
  var fcp=0;
  try{var paints=performance.getEntriesByType('paint')||[];for(var i=0;i<paints.length;i++){if(paints[i].name==='first-contentful-paint')fcp=paints[i].startTime;}}catch(e){}
  var wait=Math.max(1000,9000-Math.round(fcp||0));
  setTimeout(function(){
    try{if(boot.ready)return;if(document.querySelector('main'))return;boot.slow=true;send('error','boot: still on the splash after 9s','');}catch(e){}
  },wait);
}
armSplashCheck();
}catch(e){}
})();
`;

export function bootBeaconScript(build:string):string{
  // The build travels as a JSON literal so a quote in it cannot end the string early.
  return SCRIPT.replace('__BUILD__',JSON.stringify(String(build||'')));
}
