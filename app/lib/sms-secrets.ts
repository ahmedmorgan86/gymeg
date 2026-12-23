import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {z} from 'zod';
/** AES-256-GCM sealing for club-entered SMS credentials. Key: GYMOS_SECRETS_KEY, 32 random bytes as base64. The row identity is bound as AAD so a sealed value cannot be moved to another club or field. */
export function secretsKey(raw=process.env.GYMOS_SECRETS_KEY):Buffer|null{if(!raw)return null;const key=Buffer.from(raw,'base64');return key.length===32?key:null;}
export function sealSecret(plain:string,key:Buffer,aad:string):string{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv,{authTagLength:16});c.setAAD(Buffer.from(aad));const ct=Buffer.concat([c.update(plain,'utf8'),c.final()]);return['v1',iv.toString('base64'),c.getAuthTag().toString('base64'),ct.toString('base64')].join('.');}
export function openSecret(sealed:string,key:Buffer,aad:string):string{const [v,iv,tag,ct]=sealed.split('.');if(v!=='v1'||!iv||!tag||!ct)throw Error('sealed');const d=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64'),{authTagLength:16});d.setAAD(Buffer.from(aad));d.setAuthTag(Buffer.from(tag,'base64'));return Buffer.concat([d.update(Buffer.from(ct,'base64')),d.final()]).toString('utf8');}
export const smsAad=(owner:string,branch:string,field:'username'|'password')=>JSON.stringify(['sms',owner,branch,field]);
/** Same shapes the provider row accepts (see sms-provider.ts). */
export const credentialsSchema=z.object({username:z.string().regex(/^[A-Za-z0-9_.-]{3,64}$/),password:z.string().regex(/^[\x21-\x7e]{6,100}$/)}).strict();
export const branchSchema=z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
/** Non-secret hint only: first two characters and the length, never enough to guess the name. */
export const usernameHint=(u:string)=>u.slice(0,2)+'***('+u.length+')';
export const TESTS_PER_DAY=3;
export const TEST_TEXT='GymEG: اختبار رسالة SMS من هاتف النادي / test SMS from the club phone';
