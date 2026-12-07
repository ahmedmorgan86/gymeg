import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const component=new URL('../app/account-menu.tsx',import.meta.url).href;
const hook=registerHooks({resolve(spec,ctx,next){try{return next(spec,ctx);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec))return next(spec+'.ts',ctx);throw e;}},load(url,ctx,next){if(url===component)return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext}}).outputText};return next(url,ctx);}});
const {default:AccountMenu}=await import(component);
hook.deregister();

function render(ar,open){
 return renderToStaticMarkup(createElement(AccountMenu,{initial:'A',ar,onSettings:()=>{},onSignOut:()=>{},defaultOpen:open}));
}

test('the avatar is a menu button that starts closed',()=>{
 const html=render(true,false);
 assert.match(html,/aria-haspopup="menu"/);
 assert.match(html,/aria-expanded="false"/);
 assert.doesNotMatch(html,/تسجيل الخروج/,'a closed menu shows no items');
});

test('the open account menu carries sign out in Arabic next to account settings',()=>{
 const html=render(true,true);
 assert.match(html,/role="menu"/);
 assert.match(html,/aria-expanded="true"/);
 assert.match(html,/إعدادات الحساب/);
 assert.match(html,/تسجيل الخروج/);
 const items=[...html.matchAll(/<button[^>]*role="menuitem"[^>]*>(.*?)<\/button>/g)].map(m=>m[1].replace(/<[^>]+>/g,''));
 assert.deepEqual(items,['إعدادات الحساب','تسجيل الخروج']);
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
