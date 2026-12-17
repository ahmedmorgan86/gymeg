import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import config from '../next.config.ts';

test('next.config.ts keeps core security headers without overriding dynamic nonce CSP',async()=>{
 const rules=await config.headers();
 const all=rules.flatMap(r=>r.headers);
 assert.ok(all.some(h=>h.key==='X-Frame-Options'&&h.value==='DENY'));
 assert.ok(all.some(h=>h.key==='X-Content-Type-Options'&&h.value==='nosniff'));
 assert.ok(all.some(h=>h.key==='Strict-Transport-Security'));
 assert.ok(!all.some(h=>h.key==='Content-Security-Policy'||h.key==='Content-Security-Policy-Report-Only'));
});

// The report preview frames /api/reports/export on our own origin. That path is the only one the
// app lets itself be framed on, and the two rules must never both match: two X-Frame-Options values
// on one response are treated as invalid by browsers, which is how the preview broke.
test('the report export is framable by our own origin, and nothing else is framable at all',async()=>{
 const rules=await config.headers();
 const preview=rules.filter(r=>r.source==='/api/reports/export');
 assert.equal(preview.length,1,'exactly one rule owns the export path');
 assert.ok(preview[0].headers.some(h=>h.key==='X-Frame-Options'&&h.value==='SAMEORIGIN'));
 const general=rules.filter(r=>r.headers.some(h=>h.key==='X-Frame-Options'&&h.value==='DENY'));
 assert.equal(general.length,1);
 assert.match(general[0].source,/\(\?!api\/reports\/export\$\)/,'the global rule excludes the export path by name');
});

test('proxy.ts enforces per-request nonce-based CSP and layout.tsx opts into dynamic rendering',()=>{
 const proxySource=readFileSync(join(process.cwd(),'proxy.ts'),'utf8');
 assert.match(proxySource,/x-nonce/);
 assert.match(proxySource,/Content-Security-Policy/);
 assert.match(proxySource,/script-src 'self' 'nonce-\$\{nonce\}' 'strict-dynamic' 'wasm-unsafe-eval'/);
 assert.match(proxySource,/frame-ancestors \$\{frameAncestors\}/);
 assert.match(proxySource,/'\/api\/reports\/export'/,'the frame-ancestors exception names the export path exactly');
 assert.match(proxySource,/object-src 'none'/);
 const layoutSource=readFileSync(join(process.cwd(),'app','layout.tsx'),'utf8');
 assert.match(layoutSource,/force-dynamic/);
 assert.match(layoutSource,/headers\(\)/);
});
