import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const component=new URL('../app/account-menu.tsx',import.meta.url).href;
const hook=registerHooks({resolve(spec,ctx,next){try{return next(spec,ctx);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec)){try{return next(spec+'.ts',ctx);}catch{return next(spec+'.tsx',ctx);}}throw e;}},load(url,ctx,next){if(url===component||url.endsWith('/app/brand-image.tsx'))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext}}).outputText};return next(url,ctx);}});
const {default:AccountMenu}=await import(component);
hook.deregister();

function render(ar,open,withPin=false){
 return renderToStaticMarkup(createElement(AccountMenu,{initial:'A',ar,onSettings:()=>{},onChangePin:withPin?()=>{}:undefined,onSignOut:()=>{},defaultOpen:open}));
}

test('the avatar is a menu button that starts closed',()=>{
 const html=render(true,false);
 assert.match(html,/aria-haspopup="menu"/);
 assert.match(html,/aria-expanded="false"/);
 assert.doesNotMatch(html,/تسجيل الخروج/,'a closed menu shows no items');
});

test('the open account menu carries change password and sign out in Arabic under account settings',()=>{
 const html=render(true,true,true);
 assert.match(html,/role="menu"/);
 assert.match(html,/aria-expanded="true"/);
 assert.match(html,/إعدادات الحساب/);
 assert.match(html,/تسجيل الخروج/);
 const items=[...html.matchAll(/<button[^>]*role="menuitem"[^>]*>(.*?)<\/button>/g)].map(m=>m[1].replace(/<[^>]+>/g,''));
 assert.deepEqual(items,['إعدادات الحساب','تغيير الرقم السري','تسجيل الخروج']);
});

test('the open account menu carries sign out in English',()=>{
 const html=render(false,true);
 assert.match(html,/Account settings/);
 assert.match(html,/Sign out/);
});

test('sign out is the item that calls the sign-out handler, not the settings one',()=>{
 const source=readFileSync(new URL('../app/account-menu.tsx',import.meta.url),'utf8');
 const signOutItem=source.match(/<button[^>]*signout-item[^>]*>[\s\S]*?<\/button>/)?.[0]??'';
 assert.match(signOutItem,/onSignOut\(\)/,'the sign-out item must call the sign-out handler');
 assert.doesNotMatch(signOutItem,/onSettings\(\)/);
});

// The management and support apps open straight into the commercial shell (/clubs
// and /platform), which had no account surface at all: on a phone there was no way
// to sign out of either app. Both shells now mount the same avatar menu, and the
// account card carries the sign-out row.
const read=(name)=>readFileSync(new URL('../app/'+name,import.meta.url),'utf8');

test('both commercial shells mount the account menu',()=>{
 for(const shell of ['club-hub.tsx','commercial-panel.tsx']){
  const source=read(shell);
  assert.match(source,/import AccountMenu from '\.\/account-menu'/,shell+' must import the avatar menu');
  assert.match(source,/<AccountMenu[\s\S]{0,300}?onSignOut=/,shell+' must wire the menu sign-out');
 }
});

test('the account card shows who is signed in, and signing out belongs to the menu beside it',()=>{
 const card=read('account-card.tsx');
 assert.match(card,/name/,'the card shows the account name');
 assert.match(card,/email/,'the card shows the account email');
 assert.doesNotMatch(card,/href="\/sign-out"/,'the card must not carry its own sign-out row');
 for(const shell of ['club-hub.tsx','commercial-panel.tsx']){
  assert.match(read(shell),/<AccountMenu[\s\S]{0,300}?onSignOut=/,'the menu beside the card is the sign-out');
 }
});

test('the shells reach the account card without leaving the app',()=>{
 assert.match(read('club-hub.tsx'),/\['account',/, 'the owner hub needs a tab that shows the account card');
 assert.match(read('club-hub.tsx'),/section==='account'&&<AccountCard/);
 const panel=read('commercial-panel.tsx');
 assert.match(panel,/onSettings=\{\(\)=>setPlatformTab\('settings'\)\}/,'the platform menu opens the settings tab');
 assert.match(panel,/hidden=\{platformTab!=='settings'\}><AccountCard/,'the account card lives in the settings tab');
});

test('sign out never navigates by window.location',()=>{
 for(const shell of ['club-hub.tsx','commercial-panel.tsx'])assert.doesNotMatch(read(shell),/window\.location\.assign/);
});

test('the sign-out screen speaks one language and offers a way back',()=>{
 const page=read('sign-out/page.tsx');
 assert.doesNotMatch(page,/تسجيل الخروج \/ Sign out/,'the heading must not print both languages at once');
 assert.match(page,/usePreference<'ar'\|'en'>/,'the screen follows the reader language');
 assert.match(page,/href="\/clubs"/,'cancel returns to the clubs screen');
 assert.match(page,/role="alert"/,'a failed sign-out must say so');
 assert.match(page,/signout-confirm/,'the destructive action is its own control');
});

test('the avatar initial is centred in its badge, not pushed to the bottom',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 const rule=css.match(/\.user-avatar\{display:inline-flex[^}]*\}/)?.[0]??'';
 assert.match(rule,/align-items:center/,'the initial must be centred vertically');
 assert.match(rule,/justify-content:center/);
 assert.match(rule,/padding:0/,'button padding must not squeeze the letter out of the badge');
 assert.match(rule,/line-height:1/);
 // The commercial shell has its own button padding (.commercial-shell button is one
 // class and one element, so it beat .user-avatar and squeezed the badge to a zero-width
 // content box: the letter survived, an uploaded photo rendered 0px wide and vanished).
 const commercial=css.match(/\.commercial-shell \.user-avatar\{[^}]*\}/)?.[0]??'';
 assert.match(commercial,/padding:0/,'the shell button padding must not squeeze the photo out of the badge');
});

test('the avatar upload is capped and only takes real images',()=>{
 const route=read('api/account/avatar/route.ts');
 assert.match(route,/const MAX_BYTES = 32 \* 1024/,'the 32KB cap must be enforced server side');
 assert.match(route,/data:image\\\/\(jpeg\|png\|webp\);base64/,'only jpeg, png and webp data URLs are accepted');
 assert.match(route,/Buffer\.from\(match\[2\], 'base64'\)\.length > MAX_BYTES/,'the decoded size is what is measured');
 assert.match(route,/export async function DELETE/,'removing the photo is its own method');
});

test('the uploaded photo lives in auth metadata, not a second copy of the Google one',()=>{
 const supabase=read('lib/supabase-server-auth.ts');
 assert.match(supabase,/gymos_avatar/,'the upload is stored under its own metadata key');
 const user=read('lib/verified-user.ts');
 assert.match(user,/const own=uploaded\(meta\.gymos_avatar\)/);
 assert.match(user,/const google=https\(meta\.picture\)\?\?https\(meta\.avatar_url\)/,'the Google photo is read, never stored');
 assert.match(user,/avatarUrl:own\?\?google/,'an upload wins over the provider photo');
});
