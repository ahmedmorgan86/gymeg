// Compatibility exports for existing screens; identity comes only from Supabase Auth.
import {redirect} from 'next/navigation';
import {serverAuth} from './lib/auth';
import {verifiedUser,type VerifiedUser} from './lib/verified-user';
import {isServiceUnavailable} from './lib/service-unavailable';
export type ChatGPTUser=VerifiedUser;
export async function getChatGPTUser():Promise<ChatGPTUser|null>{return verifiedUser((await serverAuth()).auth);}
/**
 * Identity for a server component, with the outage told apart from "signed out".
 *
 * `getChatGPTUser()` raises ServiceUnavailable when the auth server is down. A page that let that
 * throw answered with a 500 error page, and a page that caught it and redirected sent the user to
 * /sign-in, which is the lie that started this work: they were signed in, the service was not
 * answering. Pages therefore ask for both facts and render the outage screen on `outage`.
 */
export async function authState():Promise<{user:ChatGPTUser|null;outage:boolean}>{
  try{return{user:await getChatGPTUser(),outage:false};}
  catch(error){if(isServiceUnavailable(error))return{user:null,outage:true};throw error;}
}
export async function requireChatGPTUser(_returnTo:string){void _returnTo;const user=await getChatGPTUser();if(user)return user;redirect('/sign-in');}
export function chatGPTSignInPath(_returnTo='/'){void _returnTo;return '/sign-in';}
export function chatGPTSignOutPath(_returnTo='/'){void _returnTo;return '/sign-out';}
