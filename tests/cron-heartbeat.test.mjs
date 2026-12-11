import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(p)=>readFileSync(p,'utf8');

test('the whatsapp cron records a trace for every authorized run',()=>{
 const route=read('app/api/cron/whatsapp/route.ts');
 assert.match(route,/import \{cronRunFinish,cronRunStart,cronSource\} from '\.\.\/\.\.\/\.\.\/lib\/cron-heartbeat'/);
 assert.match(route,/await cronRunStart\(CRON_NAME,cronSource\(request\)\)/,'the run is traced before any work starts');
 assert.match(route,/await cronRunFinish\(CRON_NAME,'ok',\{sent:result\.sent\}\)/);
 assert.match(route,/await cronRunFinish\(CRON_NAME,'error'/,'a failed run is traced as failed');
 assert.ok(
  route.indexOf('cronRunStart(CRON_NAME') < route.indexOf('runDue(owner'),
  'the trace is written before the job runs',
 );
});

test('the heartbeat trace is readable without exposing anything but timing',()=>{
 const endpoint=read('app/api/cron/heartbeat/route.ts');
 assert.match(endpoint,/readCronRun\(name\)/);
 assert.match(endpoint,/age_seconds/);
 assert.doesNotMatch(endpoint,/process\.env/,'no secrets in a public trace');
 assert.doesNotMatch(endpoint,/owner|member|phone/i,'no club data in a public trace');
});

test('the daily job is a Vercel Schedule, not a legacy cron, so it keeps execution history',()=>{
 const config=JSON.parse(read('vercel.json'));
 assert.ok(!config.crons,'crons and schedules must not coexist or the route runs twice');
 assert.equal(config.schedules['whatsapp-daily'].path,'/api/cron/whatsapp');
 assert.equal(config.schedules['whatsapp-daily'].schedule,'0 8 * * *');
 assert.equal(config.schedules['whatsapp-daily'].requestMethod,'GET','the route handler is a GET');
 const heartbeat=read('app/lib/cron-heartbeat.ts');
 assert.match(heartbeat,/x-vercel-cron-schedule/,'a schedule run is attributed to the platform');
});

test('the vm fallback skips on a fresh trace and runs when there is none',()=>{
 const guard=read('deploy/gymeg-whatsapp-cron.sh');
 assert.match(guard,/heartbeat_age\(\)/);
 assert.match(guard,/HB_MAX_AGE=\$\{HB_MAX_AGE:-3600\}/);
 assert.match(guard,/skipped: fresh heartbeat/);
 assert.match(guard,/no execution trace after grace/);
 assert.match(guard,/run_job "\$SITE"/,'the fallback runs the job on the deployment that serves the site');
 assert.doesNotMatch(guard,/127\.0\.0\.1/,'a local container is not the deployment that serves gymeg.com');
 assert.doesNotMatch(guard,/MIRROR/,'the mirror container has no cron route; pointing at it made every run answer 200 {"sent":0}');
});
