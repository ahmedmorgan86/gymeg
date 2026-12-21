// One clock convention: English prints "1:12 PM", Arabic prints "01:12 م" with a leading zero.
//
// A date reaches a client component as a string, a number or a Date: a server component passes a
// Date through React's serialisation as a Date, and the first .trim() on one threw
// "(e ?? \"\").trim is not a function" on the club subscription screen - the whole screen fell
// into the error boundary and no API had failed. Every entry point normalises first.
const text=(value:unknown):string=>{
 if(value==null)return '';
 if(typeof value==='string')return value.trim();
 if(value instanceof Date)return Number.isNaN(value.getTime())?'':value.toISOString();
 if(typeof value==='number')return Number.isFinite(value)?new Date(value).toISOString():'';
 return String(value).trim();
};
export function displayTime(value:unknown,ar:boolean,timeZone?:string){const raw=text(value);if(!raw)return '';const d=new Date(raw);if(Number.isNaN(d.getTime()))return raw;const parts=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hour12:true,timeZone}).formatToParts(d);const hour=parts.find(p=>p.type==='hour')?.value??'';const minute=parts.find(p=>p.type==='minute')?.value??'';const period=(parts.find(p=>p.type==='dayPeriod')?.value??'').toUpperCase();if(!ar)return hour+':'+minute+'\u00A0'+period;return hour.padStart(2,'0')+':'+minute+'\u00A0'+(period==='AM'?'ص':'م');}
export function displayDateTime(value:unknown,ar:boolean,timeZone?:string){const raw=text(value);if(!raw)return '';if(Number.isNaN(new Date(raw).getTime()))return raw;// Non-breaking spaces keep the separator from starting a wrapped line in the trial banner.
 return displayDate(raw)+'\u00A0·\u00A0'+displayTime(raw,ar,timeZone);}
export function displayDate(value:unknown){const raw=text(value);const iso=/^(\d{4})-(\d{2})-(\d{2})/.exec(raw);if(iso)return `${iso[3]}/${iso[2]}/${iso[1]}`;const dmy=/^(\d{2})-(\d{2})-(\d{4})$/.exec(raw);if(dmy)return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;return raw;}
