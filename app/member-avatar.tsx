'use client';
import {useEffect,useState,type CSSProperties} from 'react';
import {loadPhoto,peekPhoto} from './lib/photo-memo';
import BrandImage from './brand-image';
import type {Member} from './lib/domain';
import {demoMemberAvatarPath,syntheticMember} from './lib/demo-member-avatar';
export default function MemberAvatar({member,size=60,ar=true,className='',fallbackClassName=''}:{member:Member;size?:number;ar?:boolean;className?:string;fallbackClassName?:string}){
 const demoPhoto=demoMemberAvatarPath(member);
 const remote=member.photo??demoPhoto??null;
 // One request per photo URL, reused across renders (see lib/photo-memo).
 const [local,setLocal]=useState<string|null>(()=>remote?peekPhoto(remote):null);
 useEffect(()=>{if(!remote){setLocal(null);return;}const cached=peekPhoto(remote);if(cached){setLocal(cached);return;}let live=true;void loadPhoto(remote).then(url=>{if(live)setLocal(url);}).catch(()=>{if(live)setLocal(remote);});return()=>{live=false;};},[remote]);
 const style:CSSProperties={borderRadius:'50%',objectFit:'cover',width:size,height:size};
 const initial=<span className={fallbackClassName} style={{width:size,height:size}} aria-label={ar?'لا توجد صورة':'No photo'}>{member.name[0]}</span>;
 // A photo that fails to load falls back to the same initial the empty case shows,
 // so a member is never drawn as a broken-image glyph.
 if(remote)return <BrandImage src={local??remote} label={member.name} alt={demoPhoto?(ar?'صورة توضيحية لعضو تجريبي':'Illustrative demo member portrait'):(ar?'صورة العضو':'Member photo')} className={className} style={style} fallback={initial}/>;
 if(!syntheticMember(member))return initial;
 return null;
}
