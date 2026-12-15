/**
 * What the browser tells the egress meter about itself.
 *
 * Two facts, both of which the server cannot know and both of which decide what a row means:
 * whether the request came from a timer or from a person, and which build the tab is running
 * (an old tab and a new one behave differently, and a total that mixes them hides a fix).
 *
 * The build is read once from /api/version and remembered for the life of the page. If that
 * call fails the header is simply left off, and the server records `unknown` rather than a
 * guess. Nothing here may throw into a caller's fetch.
 */
let buildCache:string|null=null;
let buildPending:Promise<void>|null=null;

async function loadBuild(){
  if(buildCache!==null)return;
  if(!buildPending){
    buildPending=(async()=>{
      try{
        const response=await fetch('/api/version',{cache:'no-store'});
        const data=await response.json() as {build?:unknown};
        buildCache=typeof data?.build==='string'?data.build:'';
      }catch{buildCache='';}
    })();
  }
  await buildPending;
}

export async function egressHeaders(trigger:'timer'|'user'):Promise<Record<string,string>>{
  try{await loadBuild();}catch{}
  const headers:Record<string,string>={'x-gymos-poll':trigger};
  if(buildCache)headers['x-gymos-build']=buildCache;
  return headers;
}
