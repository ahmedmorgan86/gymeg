import fs from 'node:fs'; import path from 'node:path';

const patterns = {
  'getPool(': /\bgetPool\s*\(/,
  '.connect(': /\.connect\s*\(/,
  readTransaction: /\breadTransaction\b|\bwithReadTransaction\b/,
};
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mts)$/.test(e.name)) out.push(p);
  }
  return out;
};
const files = walk('app').sort();
const out = {};
for (const [k, re] of Object.entries(patterns)) out[k] = files.filter(f => re.test(fs.readFileSync(f, 'utf8')));
fs.mkdirSync('tests/fixtures', {recursive: true});
fs.writeFileSync('tests/fixtures/acquisition-surfaces.json', JSON.stringify(out, null, 1) + '\n');
console.log(Object.entries(out).map(([k, v]) => k + ' ' + v.length).join('\n'));
