import type {MetadataRoute} from 'next';
import {indexingAllowed,siteOrigin} from './lib/seo.ts';

// The public pages are open to every reader, including the assistants people ask about
// software in: naming those agents here is what makes the answer auditable, and it changes
// nothing for them because the wildcard already allowed the same pages. The app routes stay
// closed for all of them, exactly as they are for a browser.
const assistantAgents=['GPTBot','OAI-SearchBot','ChatGPT-User','ClaudeBot','Claude-User','PerplexityBot','Google-Extended','Bingbot','Applebot-Extended'];
const closed=['/api/','/auth/','/clubs','/platform','/support-login','/support-install','/member','/member-preview','/member-install','/management-install','/sign-in','/sign-out','/forgot-password','/reset-password'];

export default function robots():MetadataRoute.Robots{
 if(!indexingAllowed())return {rules:{userAgent:'*',disallow:'/'}};
 return {
  rules:[
   {userAgent:'*',allow:'/',disallow:closed},
   ...assistantAgents.map(userAgent=>({userAgent,allow:'/',disallow:closed})),
  ],
  sitemap:siteOrigin()+'/sitemap.xml',
 };
}
