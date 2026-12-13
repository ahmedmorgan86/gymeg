// Read a library's current documentation from Context7 over plain HTTP. No key, no
// account, no MCP client: the public API answers a GET.
//
//   node scripts/library-docs.mjs --search "next.js"
//   node scripts/library-docs.mjs --library vercel/next.js --topic middleware --tokens 700
//
// It prints what the service returns and nothing else: every snippet carries the
// upstream source URL, so a claim can be checked where it came from.
const BASE = process.env.CONTEXT7_BASE || 'https://context7.com/api/v1';
const args = process.argv.slice(2);
const flag = (name, fallback = '') => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const search = flag('search');
const library = flag('library');
const topic = flag('topic');
const tokens = flag('tokens', '1200');

if (!search && !library) {
  console.error('Usage:');
  console.error('  node scripts/library-docs.mjs --search "next.js"');
  console.error('  node scripts/library-docs.mjs --library vercel/next.js [--topic middleware] [--tokens 1200]');
  process.exit(2);
}

const call = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { accept: 'application/json, text/plain' } });
  return { status: response.status, body: await response.text() };
};

if (search) {
  const { status, body } = await call(`${BASE}/search?query=${encodeURIComponent(search)}`);
  if (status !== 200) {
    console.error(`Context7 search answered ${status}`);
    console.error(body.slice(0, 400));
    process.exit(1);
  }
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    console.error('Context7 search did not answer JSON');
    process.exit(1);
  }
  for (const item of parsed.results ?? []) {
    console.log(`${item.id}  (${item.title})`);
    console.log(`  ${item.description ?? ''}`);
    const versions = (item.versions ?? []).slice(0, 3).join(', ');
    if (versions) console.log(`  recent versions: ${versions}`);
    if (item.totalSnippets) console.log(`  snippets: ${item.totalSnippets}`);
    console.log('');
  }
  process.exit(0);
}

const query = new URLSearchParams({ type: 'txt', tokens });
if (topic) query.set('topic', topic);
const { status, body } = await call(`${BASE}/${library}?${query}`);
if (status !== 200) {
  console.error(`Context7 docs for ${library} answered ${status}`);
  console.error(body.slice(0, 400));
  process.exit(1);
}
if (!body.trim()) {
  console.error(`Context7 returned no documentation for ${library}${topic ? ` on "${topic}"` : ''}`);
  process.exit(1);
}
console.log(body);
