import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withEgress,egressSummary,egressHeader,egressKeysHeader,egressCollectionsHeader,rowBytes,statementLabel,meterRows} from '../app/lib/db-egress.ts';

const route = readFileSync(new URL('../app/api/member-portal/route.ts', import.meta.url), 'utf8');
const database = readFileSync(new URL('../app/lib/database.ts', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../app/api/workspace/route.ts', import.meta.url), 'utf8');

// The egress bill is what leaves Postgres for our server. These tests hold the meter that
// measures it, because every number reported from it is only as good as this count.

test('a reply is measured by the JSON of its rows', () => {
  assert.equal(rowBytes([]), 0, 'an empty reply costs nothing');
  assert.equal(rowBytes([{a:1}]), Buffer.byteLength('[{"a":1}]'), 'one row, compact JSON');
  assert.ok(rowBytes([{payload:'x'.repeat(1000)}]) >= 1000, 'a payload is counted at its size');
});

test('statements are labelled by table and, when named, by collection', () => {
  assert.equal(statementLabel('SELECT payload,revision FROM gymos.gym_states WHERE user_id=$1'), 'states');
  assert.equal(statementLabel('SELECT collection FROM gymos.gym_entities WHERE collection=ANY($2::text[])', ['o', ['members', 'visits']]), 'entities:members+visits');
  assert.equal(statementLabel("SELECT 1 FROM gymos.gym_entities WHERE collection='classes' AND branch=$2", []), 'entities:classes');
  assert.equal(statementLabel('SELECT content FROM gymos.gym_photos WHERE owner_id=$1'), 'photos');
  assert.equal(statementLabel('SELECT 1 FROM gymos.gym_entity_counters'), 'counters');
  assert.equal(statementLabel('SELECT l.* FROM gymos.tenant_licenses l'), 'other');
});

test('the meter adds every reply in the request and nothing outside it', async () => {
  const {result, bytes, queries} = await withEgress(async () => {
    meterRows('SELECT payload FROM gymos.gym_states WHERE user_id=$1', ['o'], [{payload:'{"a":1}'}]);
    meterRows('SELECT 1 FROM gymos.gym_entities WHERE collection=ANY($2::text[])', ['o', ['members']], [{entity_id:'m1'}, {entity_id:'m2'}]);
    return 'answer';
  });
  assert.equal(result, 'answer', 'the work still returns what it returned');
  assert.equal(bytes, rowBytes([{payload:'{"a":1}'}]) + rowBytes([{entity_id:'m1'}, {entity_id:'m2'}]), 'both replies counted');
  assert.deepEqual(queries.map(q => q.label).sort(), ['entities:members', 'states'], 'one line per read');
  assert.equal(queries.find(q => q.label === 'entities:members').rows, 2, 'row counts kept');
  assert.equal(egressSummary(), null, 'the meter is scoped to the request and gone afterwards');
});

test('nested requests do not leak their totals into each other', async () => {
  const outer = await withEgress(async () => {
    meterRows('SELECT payload FROM gymos.gym_states WHERE user_id=$1', [], [{payload:'aaaa'}]);
    const inner = await withEgress(async () => {
      meterRows('SELECT payload FROM gymos.gym_states WHERE user_id=$1', [], [{payload:'bbbbbbbb'}]);
      return egressSummary().bytes;
    });
    return {inner: inner.result, outer: egressSummary().bytes};
  });
  assert.equal(outer.result.inner, rowBytes([{payload:'bbbbbbbb'}]), 'the inner request counts only its own read');
  assert.equal(outer.result.outer, rowBytes([{payload:'aaaa'}]), 'the outer request keeps its own total');
});

test('the header names the biggest reads first', () => {
  const header = egressHeader([{label: 'states', bytes: 100, rows: 1}, {label: 'entities:visits', bytes: 900, rows: 9}, {label: 'other', bytes: 5, rows: 1}]);
  assert.equal(header, 'entities:visits=900 states=100 other=5');
});

test('every Postgres reply inside a scoped read passes through the meter', () => {
  assert.match(database, /function metered<T extends Queryable>/, 'one wrapper for scoped clients');
  assert.match(database, /const result=await work\(metered\(client\)\);/, 'withScope hands the wrapped client to the work');
  assert.match(database, /meterRows\(sql,values,result\?\.rows\)/, 'each reply is counted where it arrives');
});

test('the portal reports its database bytes behind the metrics flag, changing nothing else', () => {
  assert.match(route, /async function handle\(request:Request\)/, 'the answer lives in one function');
  assert.match(route, /if\(new URL\(request\.url\)\.searchParams\.get\('dbmetrics'\)!=='1'\)return handle\(request\);/, 'without the flag the answer is untouched');
  assert.match(route, /headers\.set\('x-db-bytes',String\(bytes\)\)/, 'the byte count is reported');
  assert.match(route, /headers\.set\('x-db-queries',egressHeader\(queries\)\)/, 'the biggest reads are reported');
  assert.match(route, /return new Response\(result\.body,\{status:result\.status/, 'the same body and status are returned');
});

test('a metered request also records the size of each gym_states key', async () => {
  const payload = JSON.stringify({settings: {timezone: 'Africa/Cairo', name: 'Club'}, community: {posts: [], messages: [{text: 'x'.repeat(200)}]}, competitions: {events: []}});
  const {keys, bytes} = await withEgress(async () => {
    meterRows('SELECT payload,revision FROM gymos.gym_states WHERE user_id=$1', ['o'], [{payload, revision: 3}]);
    return null;
  });
  assert.equal(bytes, rowBytes([{payload, revision: 3}]), 'the whole row is still counted');
  assert.ok(keys.community > keys.settings, 'the big key is named as the big key');
  assert.deepEqual(Object.keys(keys).sort(), ['community', 'competitions', 'settings'], 'every top-level key is sized');
  assert.equal(keys.community, Buffer.byteLength(JSON.stringify({posts: [], messages: [{text: 'x'.repeat(200)}]})), 'a key is measured at its own size');
});

test('keys are recorded only for the states read, and never outside a meter', async () => {
  const {keys} = await withEgress(async () => {
    meterRows('SELECT payload FROM gymos.gym_entities WHERE collection=ANY($2::text[])', ['o', ['members']], [{payload: '{"settings":{}}'}]);
    return null;
  });
  assert.deepEqual(keys, {}, 'an entities reply has no payload keys to size');
  meterRows('SELECT payload,revision FROM gymos.gym_states WHERE user_id=$1', ['o'], [{payload: '{"a":1}'}]);
  assert.equal(egressSummary(), null, 'outside a meter nothing is recorded at all');
});

test('the keys header names the biggest key first', () => {
  assert.equal(egressKeysHeader({settings: 900, community: 90000, competitions: 4000}), 'community=90000 competitions=4000 settings=900');
});

test('the manager workspace reports its database bytes and payload keys behind the same flag', () => {
  assert.match(workspace, /async function handle\(request:Request\)/, 'the answer lives in one function');
  assert.match(workspace, /if\(new URL\(request\.url\)\.searchParams\.get\('dbmetrics'\)!=='1'\)return handle\(request\);/, 'without the flag the answer is untouched');
  assert.match(workspace, /headers\.set\('x-db-keys',egressKeysHeader\(keys\)\)/, 'the payload keys are reported');
  assert.match(workspace, /return new Response\(result\.body,\{status:result\.status/, 'the same body and status are returned');
});

test('a metered request sizes each collection it pulled', async () => {
  const rows=[{collection:'members',payload:{id:'m1',name:'x'.repeat(100)}},{collection:'visits',payload:{id:'v1'}},{collection:'members',payload:{id:'m2'}}];
  const {collections,bytes}=await withEgress(async()=>{meterRows('SELECT collection,entity_id,position,branch,payload FROM gymos.gym_entities WHERE collection=ANY($2::text[])',['o',['members','visits']],rows);return null;});
  assert.equal(bytes,rowBytes(rows),'the whole reply is still counted');
  assert.ok(collections.members>collections.visits,'the big collection is named as the big one');
  assert.deepEqual(Object.keys(collections).sort(),['members','visits'],'one line per collection');
  assert.equal(collections.members,Buffer.byteLength(JSON.stringify({id:'m1',name:'x'.repeat(100)}))+Buffer.byteLength(JSON.stringify({id:'m2'})),'a collection is measured at the size of its rows');
});

test('the collections header names the biggest collection first', () => {
  assert.equal(egressCollectionsHeader({visits:900,members:90000,plans:4000}),'members=90000 plans=4000 visits=900');
});

test('the manager packet reports its collections behind the same flag', () => {
  assert.match(workspace, /headers\.set\('x-db-collections',egressCollectionsHeader\(collections\)\)/, 'the collections are reported');
  assert.match(workspace, /const \{result,bytes,queries,keys,collections\}=await withEgress/, 'and read from the meter');
});
