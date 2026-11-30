/** Checks SMS Gateway credentials against the gateway itself before anything is stored: 'ok' | 'badCredentials' | 'noDevice' | 'unreachable'. */
export async function verifySmsGate(username:string,password:string,transport:typeof fetch=fetch):Promise<'ok'|'badCredentials'|'noDevice'|'unreachable'>{
  try{
    const r=await transport('https://api.sms-gate.app/3rdparty/v1/devices',{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Basic '+Buffer.from(username+':'+password).toString('base64')}});
    if(r.status===401||r.status===403)return'badCredentials';
    if(!r.ok)return'unreachable';
    const data=await r.json();return Array.isArray(data)&&data.length>0?'ok':'noDevice';
  }catch{return'unreachable';}
}
