"use client";
import {useEffect,useRef,useState} from 'react';
import Image from 'next/image';
import {ShieldCheck} from 'lucide-react';
import type {Member} from '../lib/domain';
import {passCode} from '../lib/pass-code';
import {trainingText} from '../lib/training';
import {clubDesignStyle,presetThemeStyle,type ClubDesign} from '../lib/club-design';
import type {ThemeId} from '../lib/themes';
import type {CSSProperties} from 'react';
export default function MemberDigitalPass({member,gym,logo,branch,ar,theme,design}:{member:Member;gym:string;logo:string|null;branch:string;ar:boolean;theme?:ThemeId;design?:ClubDesign}){
 const code=passCode(member),[ready,setReady]=useState<{code:string;image:string}|null>(null),[failed,setFailed]=useState(false);const barcode=useRef<SVGSVGElement>(null);
 useEffect(()=>{let live=true;if(code){void Promise.all([import('qrcode'),import('jsbarcode')]).then(([q,{default:draw}])=>q.toDataURL(code,{width:300,margin:3,errorCorrectionLevel:'M'}).then(image=>{if(!live||!barcode.current)return;draw(barcode.current,code,{format:'CODE128',displayValue:false,margin:10,height:48,width:1.5});setReady({code,image});})).catch(()=>{if(live)setFailed(true);});}return()=>{live=false;};},[code]);
 const shown=ready?.code===code?ready:null;
 const themeStyle=theme||design?{...presetThemeStyle(theme),...clubDesignStyle(design)} as CSSProperties&Record<`--${string}`,string|number>:undefined;
 return <article className={'digital-member-pass'+(design?.memberImage?' has-member-cover':'')} style={themeStyle}><div className="digital-pass-brand">{logo?<span><Image src={logo} width={42} height={42} unoptimized alt=""/></span>:null}<div><b className={logo?undefined:'digital-club-primary'}>{gym}</b><small>MEMBERSHIP / ACCESS PASS</small></div><span className="digital-pass-app-mark" title="GymEG"><Image src="/icons/icon-192.png?v=20261029-gymeg" width={40} height={40} unoptimized alt="GymEG"/></span><ShieldCheck size={23}/></div><div className="digital-pass-identity">{member.photo?<Image src={member.photo} width={58} height={58} unoptimized alt={ar?'صورة العضو':'Member photo'}/>:<span className="digital-pass-avatar">{trainingText(member.name,ar).trim().slice(0,1)}</span>}<div><small>{ar?'كارت العضوية':'MEMBERSHIP CARD'}</small><h3>{trainingText(member.name,ar)}</h3><p>{trainingText(branch,ar)}</p></div></div><div className="digital-pass-ticket"><div className="digital-qr-frame" data-code={shown?.code}>{shown?<Image src={shown.image} width={220} height={220} unoptimized alt={ar?'QR الحضور الخاص بالعضو':'Member attendance QR'}/>:<p role="status">{ar?'جارٍ تجهيز الرمز…':'Preparing your code…'}</p>}</div><p>{ar?'امسح الرمز عند الاستقبال':'SCAN AT THE RECEPTION'}</p><svg ref={barcode} data-code={shown?.code} style={shown?undefined:{visibility:"hidden"}} className="digital-barcode" role="img" aria-label={ar?'باركود Code 128':'Code 128 barcode'}/><bdi className="digital-pass-serial">{shown?.code??code}</bdi>{failed&&<p role="status">{ar?'تعذر تجهيز الرمز بالكامل. حدّث الصفحة أو استخدم السيريال.':'Code rendering incomplete. Refresh or use the serial.'}</p>}</div><footer><div><small>{ar?'صالح حتى':'VALID THROUGH'}</small><bdi>{member.awaitingSubscription?(ar?'بانتظار باقة':'Awaiting package'):member.expires}</bdi></div><span>GymEG<span className="digital-pass-dot"/></span></footer></article>;
}
