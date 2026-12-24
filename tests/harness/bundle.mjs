// Bundles a real app entry point for the browser tests: the component tree, the styles
// it needs, and nothing else. No server, no database, no auth.
import {build} from 'esbuild';
import {readFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '../..');

const cache = new Map();

export async function bundle(entry, {define = {}, lang = 'ar', globalCss = false} = {}) {
  // The language is part of the identity: the two sign-in servers are the same code with a
  // different language, and without it the second call would get the first one's answer.
  const key = entry + '|' + JSON.stringify(define) + '|' + globalCss + '|' + lang;
  if (cache.has(key)) return cache.get(key);

  const result = await build({
    entryPoints: [path.join(here, 'entries', entry)],
    absWorkingDir: root,
    bundle: true,
    write: false,
    outdir: '/tmp/gymeg-harness-build',
    format: 'iife',
    target: 'chrome120',
    jsx: 'automatic',
    minify: true,
    loader: {'.tsx': 'tsx', '.ts': 'ts', '.css': globalCss ? 'css' : 'local-css', ...(globalCss ? {'.module.css': 'local-css'} : {}), '.svg': 'dataurl', '.png': 'dataurl',
      '.jpg': 'dataurl', '.jpeg': 'dataurl', '.webp': 'dataurl', '.gif': 'dataurl', '.json': 'json'},
    define: {'process.env.NODE_ENV': '"development"', ...define},
    alias: {
      'next/image': path.join(root, 'tests/browser-img-stub.tsx'),
      // Components that live under the app router call useRouter, which has no router to
      // find outside a Next app: the stub keeps them renderable in the harness.
      'next/navigation': path.join(root, 'tests/next-nav-stub.tsx'),
    },
    logLevel: 'error',
  });

  const pick = (ext) => result.outputFiles.filter(f => f.path.endsWith(ext)).map(f => f.text).join('\n');
  const sheets = ['app/globals.css', 'app/gymeg-design.css']
    .filter(f => existsSync(path.join(root, f)))
    .map(f => readFileSync(path.join(root, f), 'utf8'))
    .join('\n');

  const out = {js: pick('.js'), css: sheets + '\n' + pick('.css'), lang};
  cache.set(key, out);
  return out;
}
