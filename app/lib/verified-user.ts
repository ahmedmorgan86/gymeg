import {normalizePlatformBillingPhone} from './platform-billing-phone.ts';

export type VerifiedUser={userId:string;displayName:string;email:string;fullName:string|null;avatarUrl:string|null;uploadedAvatar:boolean;billingPhone?:string};
type AuthUser={id:string;email?:string;phone?:string;is_anonymous?:boolean;user_metadata?:Record<string,unknown>};
type Auth={getUser:()=>Promise<{data:{user:AuthUser|null};error:unknown}>};
const https=(value:unknown)=>typeof value==='string'&&/^https:\/\/[^\s"']{1,600}$/.test(value)?value:null;
const uploaded=(value:unknown)=>typeof value==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{1,43690}$/.test(value)?value:null;
// getUser verifies the token with Supabase Auth on every protected request.
export async function verifiedUser(auth:Auth):Promise<VerifiedUser|null>{const {data,error}=await auth.getUser();if(error||!data.user||data.user.is_anonymous)return null;const user=data.user;const meta=user.user_metadata??{};const name=typeof meta.name==='string'?meta.name.slice(0,150):null;
 // The account photo: our own uploaded image wins, then the Google picture from sign-in.
 // The Google photo is only ever read from the provider, never copied into storage.
 const own=uploaded(meta.gymos_avatar);const google=https(meta.picture)??https(meta.avatar_url);
 const billingPhone=normalizePlatformBillingPhone(meta.gymos_billing_phone)??normalizePlatformBillingPhone(user.phone);
 return{...(billingPhone?{billingPhone}:{}),userId:user.id,displayName:name||user.email||'Member',email:user.email??'',fullName:name,avatarUrl:own??google,uploadedAvatar:Boolean(own)};}
