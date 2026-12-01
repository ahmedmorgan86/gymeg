import {createHash} from 'node:crypto';
/** ZKTeco "push" (ADMS) attendance upload, written from the public protocol description. Only the identity and the punch time are used. */
export type AdmsPunch={pin:string;stamp:string;status:string};
export function parseAttlog(body:string):AdmsPunch[]{
 const out:AdmsPunch[]=[];
 for(const line of body.split(/\r?\n/).slice(0,500)){
  const f=line.split('\t');let pin='',stamp='',status='0';
  if(f.length>=2&&/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d$/.test(f[1].trim())){pin=f[0].trim();stamp=f[1].trim().replace('T',' ');status=(f[2]??'0').trim();}
  else{const m=/^(\S{1,250})\s+(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)(?:\s+(\d+))?/.exec(line.trim());if(!m)continue;pin=m[1];stamp=m[2];status=m[3]??'0';}
  if(pin&&pin.length<=250)out.push({pin,stamp,status});
 }
 return out;
}
/** Wall time written by the device, in the club time zone, to a UTC instant. */
export function deviceTimeToUtc(stamp:string,timeZone:string){
 const m=/^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(stamp);if(!m)return NaN;
 const guess=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+m[6]);
 const parts=new Intl.DateTimeFormat('en-US',{timeZone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(guess));
 const g=(t:string)=>Number(parts.find(p=>p.type===t)!.value);
 return guess-(Date.UTC(g('year'),g('month')-1,g('day'),g('hour'),g('minute'),g('second'))-guess);
}
/** Status 1 and 5 are check-out in the ZKTeco convention. Everything else (0 check-in, 4 overtime in, 255 and unknown codes) counts as entry. */
export const punchDirection=(status:string)=>status==='1'||status==='5'?'out' as const:'in' as const;
export const punchEventId=(device:string,p:AdmsPunch)=>createHash('sha256').update(JSON.stringify([device,p.pin,p.stamp])).digest('hex').slice(0,40);
/** Punches older (or newer) than this are history or clock errors and are skipped, so a first upload never replays the old log. */
export const PUNCH_WINDOW_MS=10*60*1000;
export function acceptablePunches(punches:AdmsPunch[],timeZone:string,now:number){
 let skipped=0;const ok:Array<AdmsPunch&{utc:number}>=[];
 for(const p of punches){const utc=deviceTimeToUtc(p.stamp,timeZone);if(Number.isFinite(utc)&&Math.abs(utc-now)<=PUNCH_WINDOW_MS)ok.push({...p,utc});else skipped++;}
 return{ok,skipped};
}
export const admsOptions=(serial:string)=>['GET OPTION FROM: '+serial.replace(/[^A-Za-z0-9._-]/g,'').slice(0,40),'ErrorDelay=60','Delay=30','TransTimes=00:00;14:05','TransInterval=1','TransFlag=TransData AttLog','Realtime=1','Encrypt=None',''].join('\n');
