import {readPushToken} from '../../../../../lib/device-secrets';
export async function POST(_r:Request,{params}:{params:Promise<{token:string}>}){
 const ok=process.env.GYMOS_DEVICE_BRIDGE_ENABLED==='1'&&readPushToken((await params).token);
 return new Response(ok?'OK':'ERROR',{status:ok?200:403,headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}});
}
