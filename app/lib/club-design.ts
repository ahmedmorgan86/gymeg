import {z} from 'zod';
import {isPhotoDataUrl} from './photo-data-url.ts';
/** Largest accepted WebP side for club background/member images. JPEG keeps the legacy prefix rule. */
export const CLUB_IMAGE_SIDE=2048;
import {themes,type ThemeId} from './themes.ts';
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
const image=z.string().max(300000).refine(v=>isPhotoDataUrl(v,300000,CLUB_IMAGE_SIDE)).nullable();
export const clubDesignSchema=z.object({v:z.number().int().optional(),accent:color,background:color,surface:color,text:color,sidebar:color,sidebarText:color,muted:color,border:color,radius:z.number().int().min(0).max(30),buttonRadius:z.number().int().min(0).max(30),fontSize:z.number().int().min(14).max(20),fontWeight:z.number().int().min(600).max(900),density:z.enum(['comfortable','compact']),motion:z.boolean(),backgroundImage:image,memberImage:image}).strict();
export type ClubDesign=z.infer<typeof clubDesignSchema>;
function luminance(hex:string){const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
export function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function validClubDesign(value:unknown):value is ClubDesign{const p=clubDesignSchema.safeParse(value);return p.success&&contrast(p.data.text,p.data.background)>=4.5&&contrast(p.data.text,p.data.surface)>=4.5&&contrast(p.data.sidebarText,p.data.sidebar)>=4.5&&contrast(p.data.muted,p.data.surface)>=3;}
export function defaultClubDesign(id?:ThemeId):ClubDesign{const t=themes.find(t=>t.id===id)??themes[0];return{accent:t.accent,background:t.bg,surface:t.surface,text:t.text,sidebar:t.surface,sidebarText:t.text,muted:t.dark?'#bcc1c9':'#626a76',border:t.dark?'#555565':'#dcdce5',radius:20,buttonRadius:12,fontSize:16,fontWeight:700,density:'comfortable',motion:true,backgroundImage:null,memberImage:null};}
/* The accent and the colour scheme only. The page palette belongs to app/design-kit.css, and anything
   this function writes is applied inline on <html>, where inline beats every stylesheet - so a theme
   preset that carried --bg/--surface/--line kept the old palette on screen while the kit's tokens
   measured correct. Surfaces that need the preset's palette scoped to themselves (a card, a pass)
   keep using presetThemeStyle. */
export function presetAccentStyle(id?:ThemeId){const t=themes.find(t=>t.id===id)??themes[0];return{'--purple':t.accent,'--accent':t.accent,'--pt-primary':t.accent,'--pt-electric':t.accent,'--club-accent-text':contrast('#ffffff',t.accent)>=4.5?'#ffffff':'#101018',colorScheme:t.dark?'dark':'light'} as const;}
export function presetThemeStyle(id?:ThemeId){const t=themes.find(t=>t.id===id)??themes[0];return{'--purple':t.accent,'--accent':t.accent,'--pt-primary':t.accent,'--pt-electric':t.accent,'--club-accent-text':contrast('#ffffff',t.accent)>=4.5?'#ffffff':'#101018','--bg':surfaceTier(t.bg,t.surface),'--surface':t.surface,'--surface-soft':t.surface,'--text':t.text,'--muted':t.dark?'#bcc1c9':'#626a76','--line':t.dark?'#ffffff24':'#17212d1c','--purple-soft':t.accent+'1c',colorScheme:t.dark?'dark':'light'};}
/** True when a background and a surface are so close in lightness that the two read as one field. */
export function surfaceTier(background:string,surface:string){
  const gap=contrast(background,surface);
  if(gap>=1.09)return background;
  const light=luminance(background)>0.5;
  const target=light?'#000000':'#ffffff';
  const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
  return mix(background,target,light?0.055:0.10);
}
export function clubDesignStyle(d?:ClubDesign,themeId?:ThemeId){if(!d||!validClubDesign(d))return{};const th=themeId?themes.find(x=>x.id===themeId):undefined;const clash=!!th&&((luminance(d.background)>0.5)!==!th.dark);const background=clash?th!.bg:d.background,surface=clash?th!.surface:d.surface,text=clash?th!.text:d.text,muted=clash?(th!.dark?'#bcc1c9':'#626a76'):d.muted,line=clash?(th!.dark?'#ffffff24':'#17212d1c'):d.border;/* A design saved before the design kit carries a whole palette. Applied inline on <html> it beats the kit's
   tokens (inline always wins over a stylesheet), so a club that saved one before the kit kept a grey page
   while every token fix showed correct in the CSS and never on screen. A design with no `v` is legacy: it
   keeps its accent, radius, density and images, and stops painting the page. The current editor saves v:2. */
const palette=d.v===2?{'--ink':text,'--sub':muted,'--bg':surfaceTier(background,surface),'--background':surfaceTier(background,surface),'--surface':surface,'--surface-soft':surface,'--text':text,'--muted':muted,'--line':line}:{};return{'--reading-scale':d.fontSize/16,'--accent':d.accent,'--purple':d.accent,'--primary':d.accent,'--pt-primary':d.accent,'--pt-electric':d.accent,'--purple-soft':d.accent+'1c','--club-sidebar':d.sidebar,'--club-sidebar-text':d.sidebarText,'--club-radius':d.radius+'px','--club-button-radius':d.buttonRadius+'px','--club-font-size':d.fontSize+'px','--club-font-weight':d.fontWeight,'--club-gap':d.density==='compact'?'12px':'24px','--club-accent-text':contrast('#ffffff',d.accent)>=4.5?'#ffffff':'#101018','--club-background-image':d.backgroundImage?`url("${d.backgroundImage}")`:'none','--club-member-image':d.memberImage?`url("${d.memberImage}")`:'none',...palette};}

// The palette review preview is built from this branch only; see the project Ignored Build Step.
