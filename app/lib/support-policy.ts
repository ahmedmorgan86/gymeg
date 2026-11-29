export function supportWriteBlocked(method:string,path:string,active:boolean){return active&&!['GET','HEAD','OPTIONS'].includes(method.toUpperCase())&&path.startsWith('/api/')&&path!=='/api/commercial';}
// The proxy must exempt /api/commercial so a support session can be exited.
// The route itself allows only session exit while active. A select would mutate
// gymos-space and clear the support cookie, silently ending read-only mode.
export function supportCommercialWriteBlocked(action:unknown,active:boolean){return active&&String(action)!=='support.stop';}
