"use client";
import {clubLogoSrc,logoSrc,clubLogoUrl} from './lib/club-logo';
import {useEffect} from 'react';import {usePreference} from './use-preference';import {parseBrand,validBrandLogo,type ClubBrand} from './lib/branding';import {BRAND_COOKIE,brandCookieValue,brandCookieAttributes,type BrandCookie} from './lib/brand-cookie';import type {Packet} from './lib/client-types';
function link(rel:string,href:string){let item=document.head.querySelector<HTMLLinkElement>('link[rel="'+rel+'"]');if(!item){item=document.createElement('link');item.rel=rel;document.head.appendChild(item);}item.href=href;return item;}
export function clearClubBrand(){localStorage.removeItem('gymos.branding.last');document.title='GymEG';for(const item of document.head.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]'))item.setAttribute('href','/favicon.ico');link('manifest','/manifest.webmanifest');(window as Window&{chrome?:{webview?:{postMessage:(v:unknown)=>void}}}).chrome?.webview?.postMessage({type:'gymos-desktop',action:'branding',clear:true});}
export default function useClubBrand(packet:Packet|null,initial:BrandCookie|null=null){const [cached,setCached]=usePreference<string>('gymos.branding.last','');const saved=parseBrand(cached);const owner=packet?.owner,name=packet?.state.settings.name,logo=packet?.state.settings.logo;useEffect(()=>{if(!owner||!name||packet?.support)return;const current:ClubBrand={owner,name,logo:clubLogoSrc(packet!.state.settings,owner)};try{setCached(JSON.stringify(current));}catch{}
 // The same identity in a cookie, so the next page load can draw the splash with the club's logo
 // on the server instead of starting at the app mark. Name and logo version only - the image is
 // served by /api/club-logo, and nothing secret goes in here.
 try{document.cookie=BRAND_COOKIE+'='+encodeURIComponent(brandCookieValue({owner,name,logoVersion:(packet?.state.settings as {logoVersion?:string|null}).logoVersion??null}))+brandCookieAttributes();}catch{}document.title=name+' · GymEG';(window as Window&{chrome?:{webview?:{postMessage:(v:unknown)=>void}}}).chrome?.webview?.postMessage({type:'gymos-desktop',action:'branding',...current});},[owner,name,logo,setCached,packet?.support]);// Before the packet, the server's cookie is what the splash draws: the club's own logo from the
// first byte, instead of the app mark swapping to it a moment later. The cached copy is the
// fallback for a browser that has none (a new visitor, or a club with no logo).
const early:ClubBrand|null=initial?{owner:initial.owner,name:initial.name,logo:clubLogoUrl(initial.logoVersion,initial.owner)}:saved;
return packet?{owner:packet.owner,name:packet.state.settings.name,logo:clubLogoSrc(packet.state.settings,packet.owner)}:early;}
