import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
// The feed prints a label per event kind and, under it, who said it. A consent typed by staff used
// to fall through to the generic "recorded activity" line, so a member's own answer and a yes
// recorded by the club read the same; and the member's own answer carried no name at all.
const workspace=readFileSync(new URL('../app/workspace.tsx',import.meta.url),'utf8');
const route=readFileSync(new URL('../app/api/consent-link/route.ts',import.meta.url),'utf8');
test('both staff consent decisions have their own line in the feed',()=>{
  for(const kind of ['member.whatsapp.consent.given','member.whatsapp.consent.withdrawn']){
    const at=workspace.indexOf('"'+kind+'":t(');
    assert.ok(at>0,kind+' has no label, so it falls through to the generic line');
    assert.match(workspace.slice(at,at+200),/"[\u0600-\u06FF][^"]+","[A-Z][^"]+"/);
  }
  // The member's own tap keeps its own label, so the three never read the same.
  assert.ok(workspace.includes('"member.whatsapp.consent":t('));
});
test('the member\'s own answer carries the member name, because its actor is never printed',()=>{
  const at=route.indexOf("kind: 'member.whatsapp.consent'");
  assert.ok(at>0);
  assert.match(route.slice(at,at+200),/detail: m\.name/);
});
