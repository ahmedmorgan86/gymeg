import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const route=readFileSync(new URL('../app/api/member-code/route.ts',import.meta.url),'utf8');

test('A demo member can be issued a portal code, and an archived member still cannot',()=>{
  const lookup=route.match(/const m=state\.members\.find\(([^;]*)\);/);
  assert.ok(lookup,'the member lookup is still there');
  assert.ok(!lookup[1].includes('!m.demo'),'a demo member must not be filtered out: a club whose members are all demo rows would have no member portal');
  assert.ok(lookup[1].includes('!m.archived'),'an archived member is still refused');
});

test('Removing the demo filter does not touch who may call the route',()=>{
  assert.match(route,/const hasAccess=\['owner','manager'\]\.includes\(ctx\.role\)\|\|/,'owner and manager keep the route');
  assert.match(route,/receptionPermitted\(ctx\.role,'member\.details'/,'the reception grant still counts');
  assert.match(route,/if\(!hasAccess\)return reply\(\{error:'forbidden'\},403\)/,'a caller without access is still refused');
  assert.match(route,/if\(!ctx\)return reply\(\{error:'auth'\},401\)/,'no session is still 401');
  assert.match(route,/if\(!\[.*'read'.*'rotate'.*'revoke'.*'requireChange'.*'setPin'.*\]\.includes\(body\.action\)\)/,'the action list is still closed');
});
