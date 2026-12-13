import {registerHooks} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import ts from 'typescript';
const app=new URL('../app/',import.meta.url).href;
const components=new URL('../components/',import.meta.url).href;
registerHooks({
  resolve(spec,ctx,next){
    if(spec==='server-only')return{url:'data:text/javascript,export{}',shortCircuit:true};
    if(spec==='next/dynamic')return next('next/dynamic.js',ctx);
    if(spec==='next/image')return{url:'data:text/javascript,export default "img";',shortCircuit:true};
    if(spec==='next/script')return{url:'data:text/javascript,export default function Script(){return null;}',shortCircuit:true};
    if(['next/link','next/navigation'].includes(spec))return{url:'data:text/javascript,export const useRouter=()=>({push(){},refresh(){}});export default "a";',shortCircuit:true};
    if(spec.startsWith('@/')){
      const base=new URL('../'+spec.slice(2),import.meta.url).href;
      for(const suffix of ['','.ts','.tsx'])if(existsSync(new URL(base+suffix)))return next(base+suffix,ctx);
    }
    if(spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec)){for(const ext of ['.ts','.tsx'])if(existsSync(new URL(spec+ext,ctx.parentURL)))return next(spec+ext,ctx);}
    return next(spec,ctx);
  },
  load(url,ctx,next){
    if(url.endsWith('.module.css'))return{format:'module',shortCircuit:true,source:'export default {};'};
    if(url===app+'lib/database.ts')return{format:'module',shortCircuit:true,source:'export const getPool=()=>globalThis.__setupPool;'};
    if((url.endsWith('.tsx')||url.endsWith('.ts'))&&(url.startsWith(app)||url.startsWith(components)))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ESNext}}).outputText};
    return next(url,ctx);
  }
});
