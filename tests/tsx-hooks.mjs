import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

/**
 * Node cannot load the app's source without help: the imports are extensionless, the files are a mix
 * of .ts and .tsx, and node resolves neither on its own.
 *
 * This hook used to live inline in six test files and tried only `.ts`. On 23 December a screen
 * started importing `./club-board` (a .tsx file) and every test that imported that screen died at
 * import time with ERR_MODULE_NOT_FOUND - a red suite that said nothing about the app. Trying .tsx
 * as well is the whole fix, in one place, so the next component to gain a .tsx dependency does not
 * break six files at once.
 */
export function registerSourceHooks() {
  return registerHooks({
    resolve(spec, ctx, next) {
      try {
        return next(spec, ctx);
      } catch (error) {
        if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !spec.startsWith('.') || /\.[a-z]+$/i.test(spec)) throw error;
        for (const extension of ['.ts', '.tsx']) {
          try {
            return next(spec + extension, ctx);
          } catch {
            // try the next extension
          }
        }
        throw error;
      }
    },
    // A .tsx that arrives through this hook is transpiled here: node strips types from .ts, and a
    // component needs its JSX turned into calls before node will take it.
    load(url, ctx, next) {
      // A CSS module is a class-name map to the bundler. Here it is a stand-in that answers every
      // name with that name, so a component's className still reads like a class rather than nothing.
      if (url.endsWith('.css')) {
        return {format: 'module', shortCircuit: true, source: 'const styles=new Proxy({},{get:(_,key)=>String(key)});export default styles;'};
      }
      if (!url.endsWith('.tsx')) return next(url, ctx);
      const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
        compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX},
      }).outputText;
      return {format: 'module', shortCircuit: true, source};
    },
  });
}
