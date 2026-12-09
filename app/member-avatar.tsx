'use client';
import type {CSSProperties} from 'react';
import BrandImage from './brand-image';
import type {Member} from './lib/domain';
import {demoMemberAvatarPath,syntheticMember} from './lib/demo-member-avatar';
export default function MemberAvatar({member,size=60,ar=true,className='',fallbackClassName=''}:{member:Member;size?:number;ar?:boolean;className?:string;fallbackClassName?:string}){
 const demoPhoto=demoMemberAvatarPath(member);
 const style:CSSProperties={borderRadius:'50%',objectFit:'cover',width:size,height:size};
 const initial=<span className={fallbackClassName} style={{width:size,height:size}} aria-label={ar?'لا توجد صورة':'No photo'}>{member.name[0]}</span>;
 // A photo that fails to load falls back to the same initial the empty case shows,
 // so a member is never drawn as a broken-image glyph.
 if(member.photo||demoPhoto)return <BrandImage src={member.photo??demoPhoto!} label={member.name} alt={demoPhoto?(ar?'صورة توضيحية لعضو تجريبي':'Illustrative demo member portrait'):(ar?'صورة العضو':'Member photo')} className={className} style={style} fallback={initial}/>;
 if(!syntheticMember(member))return initial;
 return null;
}
