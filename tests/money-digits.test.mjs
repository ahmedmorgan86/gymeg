import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';

// Currency cards render the numeral at the same size as every other card value. Arabic-Indic
// digits (the default numbering system of ar-EG) render smaller in the app font, so the currency
// formatter has to ask for Latin digits explicitly. Date formatters are unaffected.
function walk(dir){
  return readdirSync(dir).flatMap(name=>{
    const p=join(dir,name);
    return statSync(p).isDirectory()?walk(p):(p.endsWith('.tsx')||p.endsWith('.ts')?[p]:[]);
  });
}

test('currency formatting never falls back to Arabic-Indic digits',()=>{
  const offenders=[];
  for(const file of walk('app')){
    const src=readFileSync(file,'utf8');
    for(const m of src.matchAll(/Intl\.NumberFormat\([^)]*\)/g)){
      const call=m[0];
      if(call.includes("'ar-EG'")&&!call.includes('-u-nu-latn')) offenders.push(file);
    }
  }
  assert.deepEqual(offenders,[],`NumberFormat calls missing -u-nu-latn: ${offenders.join(', ')}`);
});
