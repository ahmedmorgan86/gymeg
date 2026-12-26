import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});

const {clubLogoUrl,logoSrc,clubLogoSrc}=await import('../app/lib/club-logo.ts');
const {memberView}=await import('../app/lib/member-view.ts');
const {emptyState}=await import('../app/lib/domain.ts');

const slice=readFileSync(new URL('../app/lib/workspace-slice.ts',import.meta.url),'utf8');
const space=readFileSync(new URL('../app/lib/server-workspace.ts',import.meta.url),'utf8');
const portalSlice=readFileSync(new URL('../app/lib/member-portal-slice.ts',import.meta.url),'utf8');
const packet=readFileSync(new URL('../app/lib/workspace-packet.ts',import.meta.url),'utf8');
const route=readFileSync(new URL('../app/api/club-logo/route.ts',import.meta.url),'utf8');
const cards=readFileSync(new URL('../app/cards.tsx',import.meta.url),'utf8');
const header=readFileSync(new URL('../app/report-header.tsx',import.meta.url),'utf8');

// The club logo is 118 KB of base64 inside settings, and settings travels with every read. These
// tests hold the two rules that matter: a display read never carries those bytes, and a write
// still does - a stripped read that a save wrote back would delete the club's logo.

const PNG='data:image/png;base64,'+Buffer.from('\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89','latin1').toString('base64');

test('a version becomes one URL and nothing else', () => {
  assert.equal(clubLogoUrl('abc123'), '/api/club-logo?v=abc123');
  assert.equal(clubLogoUrl(null), null, 'no logo, no URL');
  assert.equal(clubLogoUrl(undefined), null);
  assert.equal(clubLogoUrl(''), null);
});

test('a screen renders the served URL or a stored data URL, never junk', () => {
  assert.equal(logoSrc('/api/club-logo?v=abc123'), '/api/club-logo?v=abc123', 'the URL the packet hands it');
  assert.equal(logoSrc(PNG), PNG, 'the raw bytes still render on the paths that read the club state');
  assert.equal(logoSrc('javascript:alert(1)'), null);
  assert.equal(logoSrc('/api/other'), null);
  assert.equal(logoSrc(null), null);
  assert.equal(logoSrc(undefined), null);
});

test('the display read never selects the logo, and the version is computed in the same statement', () => {
  assert.match(slice, /\(payload::jsonb #- '\{settings,logo\}'\)::text AS payload/, 'the payload leaves Postgres without the logo');
  assert.match(slice, /left\(encode\(sha256\(convert_to\(payload::jsonb->'settings'->>'logo','UTF8'\)\),'hex'\),16\)/, 'the version comes from the same row');
  assert.match(slice, /settings\.logoVersion=r\.logo_version/, 'the state carries the version, not the bytes');
  assert.match(slice, /const strip=opts\?\.stripLogo===true;/, 'the strip is opt-in, because a write must still see the logo');
  assert.match(slice, /'SELECT payload,revision,NULL::text AS logo_version FROM gymos\.gym_states WHERE user_id=\$1'/, 'every other read keeps the stored row');
});

test('only the display callers ask for the strip', () => {
  assert.match(space, /readMemberSlice\(sliceBackend\(\),owner,memberId,branch,normalize,\{stripLogo:true\}\)/, 'the member full load');
  assert.match(space, /normalize,\{stripLogo:true\}\)/, 'the manager packet');
  assert.match(portalSlice, /\{skipOccupancy:true,stripLogo:true\}/, 'the member poll');
});

test('the write paths still read the logo, so a save cannot delete it', () => {
  assert.match(space, /async function readSpace\(owner:string\)\{[^]*?SELECT payload,revision FROM gym_states/, 'the full read keeps the row as stored');
  assert.match(space, /async function readSpaceForWrite\(owner:string\)\{[^]*?SELECT payload,revision FROM gym_states/, 'and so does the read a write is built on');
  assert.doesNotMatch(space.split('async function readSpaceForWrite')[1].split('export async function hash')[0], /#-|delete [a-z]+\.logo/, 'nothing strips the logo near the write read');
  assert.doesNotMatch(space.split('async function readSpaceCore')[1].split('async function readSpaceForWrite')[0], /#-/, 'and the shared core read keeps it too');
});

test('the packet carries a URL, never the bytes', () => {
  assert.match(packet, /const version=known\?\?clubLogoVersion\(state\.settings\.logo\);/, 'the packet builds the version even when the read still holds the bytes');
  assert.match(packet, /if\(url\)\{state\.settings\.logo=url;/, 'and replaces the logo only when it has a URL to replace it with');
});

test('a save answers with the URL too, not the bytes it just wrote', () => {
  // The write path reads the stored row, so its state still holds the logo; the packet computes
  // the version from those bytes instead of shipping 118 KB back on every save.
  assert.match(packet, /import \{clubLogoVersion\} from '\.\/club-logo-server\.ts';/, 'the packet can hash the stored logo');
  assert.match(packet, /const version=known\?\?clubLogoVersion\(state\.settings\.logo\);/, 'no version, so one is computed');
});

test('the slice read forwards the strip to the backend', () => {
  const readSlice=slice.split('export async function readSlice')[1].split('export async function readMemberSlice')[0];
  assert.match(readSlice, /\},\{stripLogo:opts\?\.stripLogo\}\)/, 'readSlice passes the option through, or the manager packet silently reads the whole payload');
});

test('a member view carries the URL, and a club with no logo gets nothing to render', () => {
  const s=emptyState(),b=s.branches[0].id;
  s.members=[{id:'m1',branch:b,name:'M',phone:'0',joined:'2026-01-01',expires:'2027-12-31',demo:false,archived:false,consent:true,card:'C1'}];
  const now='2026-03-15T11:00:00.000Z';
  const withVersion={...s,settings:{...s.settings,logoVersion:'v1234567890abcde'}};
  assert.equal(memberView(withVersion,'m1',b,now).gym.logo,'/api/club-logo?v=v1234567890abcde','the member app loads the logo once');
  assert.equal(memberView(s,'m1',b,now).gym.logo,null,'a club with no logo has no URL and no error');
  assert.doesNotMatch(JSON.stringify(memberView(withVersion,'m1',b,now)),/data:image\/png;base64/,'no bytes in the member view');
});

test('every screen that gated on a data URL now accepts the served one', () => {
  assert.match(cards, /logoSrc\(logo\)/, 'member passes render the served logo');
  assert.doesNotMatch(cards, /validBrandLogo\(logo\)/, 'and no longer refuse it');
  assert.match(header, /logoSrc\(settings\.logo\)\?\?'\/icons\/icon-192\.png/, 'reports keep the club logo and fall back when there is none');
});

test('a version becomes one URL, with the club named only when it has to be', () => {
  assert.equal(clubLogoUrl('abc123'), '/api/club-logo?v=abc123', 'a session names no club');
  assert.equal(clubLogoUrl('abc123','club-1'), '/api/club-logo?v=abc123&owner=club-1', 'a visitor names the club');
  assert.equal(logoSrc('/api/club-logo?v=abc123&owner=club-1'), '/api/club-logo?v=abc123&owner=club-1');
});

test('the logo route is public, cached by version, and never a broken image', () => {
  assert.match(route, /const codeIdentity=codeToken\?await codeMemberIdentity\(request\):null;/, 'a member session is honoured');
  assert.match(route, /try\{const ctx=await context\(\);owner=ctx\?\.owner\?\?null;\}catch\{owner=null;\}/, 'a manager session is honoured, and a closed licence still gets its logo');
  assert.doesNotMatch(route, /reply\(\{error:'auth'\},401\)/, 'a visitor with no session is not refused the club logo');
  assert.match(route, /if\(named&&validBrandLogo\(named\)&&wanted&&clubLogoVersion\(named\)===wanted\)\{owner=candidate;/, 'no session names a club only with the version it already held');
  assert.match(route, /asked\.startsWith\('tenant:'\)\?\[asked\]:\[asked,'tenant:'\+asked\]/, 'gym_states is keyed by the storage key, so the tenant: form is accepted too');
  const signedIn=route.split("if(!owner)return serveMark(request,'public, max-age=300');")[1]||'';
  assert.match(signedIn, /const keys=owner\.startsWith\('tenant:'\)\?\[owner\]:\[owner,'tenant:'\+owner\];/, 'a signed-in session that names the bare tenant id still finds the row under the storage key');
  assert.match(signedIn, /for\(const key of keys\)/, 'and the logo is resolved through both keys on the session path, not only through the ?owner parameter');
  assert.match(route, /if\(!owner\)return serveMark\(request,'public, max-age=300'\)/, 'no club named, so the app mark');
  assert.match(route, /if\(!stored\|\|!validBrandLogo\(stored\)\)return serveMark/, 'a club with no logo gets the app mark, not a broken image');
  assert.doesNotMatch(route, /return reply\(\{error:'notFound'\},404\)/, 'and not a 404 in the console on every screen');
  assert.match(route, /max-age=31536000, immutable/, 'an unchanged logo is never downloaded twice');
  assert.match(route, /if\(ifNoneMatch\(request,etag\)\)return new Response\(null,\{status:304/, 'a repeat is a 304 with no body');
  assert.match(route, /const cache=wanted&&wanted===clubLogoVersion\(stored\)\?IMMUTABLE:'private, no-store';/, 'a stale version is corrected rather than cached');
});

test('a request that holds the club\'s own version is answered with that club, session or not', () => {
  const routeText=route;
  const askedBranch=routeText.indexOf("if(asked&&wanted){");
  const sessionBranch=routeText.indexOf("if(!owner)owner=codeIdentity?codeIdentity.owner_id:null;");
  assert.ok(askedBranch>0,'the ?owner+?v branch exists');
  assert.ok(sessionBranch>0,'the session branch exists');
  assert.ok(askedBranch<sessionBranch,'the named club is tried before the session owner, or a signed-in manager sees the app mark over another club\'s logo');
  assert.match(routeText,/clubLogoVersion\(named\)===wanted/,'the version still has to match the stored logo, so the branch cannot walk the clubs');
});

test('the sidebar keeps every row in the flow: no inner scroll box of its own', () => {
  const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
  assert.match(css,/\.sidebar nav\{flex:0 0 auto\}/,'the nav keeps its natural height');
  assert.doesNotMatch(css,/\.sidebar nav\{[^}]*overflow-y:auto/,'the nav does not clip its own rows');
  assert.match(css,/\.sidebar-bottom\{flex:0 0 auto\}/,'the bottom block follows in the flow');
  assert.match(css,/\.sidebar\{[^}]*overflow-y:auto/,'the sidebar itself scrolls, so nothing can sit over a row');
});

test('every logo URL the packet hands a screen names the club, so an <img> in a session still gets the club logo', () => {
  const packetText=readFileSync(new URL('../app/lib/workspace-packet.ts',import.meta.url),'utf8');
  assert.match(packetText,/clubLogoUrl\(version,ctx\.tenantId\)/,'the packet URL carries the owner; without it a signed-in screen gets the app mark (26 December 2026)');
  assert.equal(clubLogoUrl('e34b7c2d','3b073e37-0000'), '/api/club-logo?v=e34b7c2d&owner=3b073e37-0000','both parameters travel together');
  assert.equal(clubLogoUrl('e34b7c2d'), '/api/club-logo?v=e34b7c2d','a caller with no club still gets a URL, and the route answers with the mark');
});

test('every screen that draws the club logo names the club, from one choke point', () => {
  assert.equal(clubLogoSrc({logoVersion:'e34b7c2d'},'t1'), '/api/club-logo?v=e34b7c2d&owner=t1','the version plus the club it belongs to');
  assert.equal(clubLogoSrc({logoVersion:null,logo:PNG},'t1'), PNG,'a stored data URL still renders as itself');
  assert.equal(clubLogoSrc({logo:null},'t1'), null,'nothing to draw, nothing to show');
  const hook=readFileSync(new URL('../app/use-club-brand.ts',import.meta.url),'utf8');
  assert.match(hook,/clubLogoSrc\(packet\.state\.settings,packet\.owner\)/,'the hook builds the URL itself instead of trusting the packet string');
  const settings=readFileSync(new URL('../app/club-settings.tsx',import.meta.url),'utf8');
  assert.match(settings,/clubLogoSrc\(state\.settings,tenant\)/,'the club settings image names the club too');
});
