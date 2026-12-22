// One way to check a calendar day. A regex accepts 2026-02-31; Date.parse accepts it too and rolls
// it to 3 March, so neither is a check. The round trip is: Date has to give the same day back.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isRealDay} from '../app/lib/real-day.ts';

test('a day that does not exist is rejected, and the ones that do are not',()=>{
  assert.equal(isRealDay('2026-02-31'),false,'31 February does not exist');
  assert.equal(isRealDay('2026-04-31'),false,'April has 30 days');
  assert.equal(isRealDay('2026-13-01'),false,'there is no month 13');
  assert.equal(isRealDay('2026-00-10'),false,'there is no month 0');
  assert.equal(isRealDay('2026-02-29'),false,'2026 is not a leap year');
  assert.equal(isRealDay('2028-02-29'),true,'2028 is a leap year');
  assert.equal(isRealDay('2026-12-21'),true,'an ordinary day passes');
  assert.equal(isRealDay('2026-1-5'),false,'the format is strict');
  assert.equal(isRealDay('21/12/2026'),false,'the format is strict');
  assert.equal(isRealDay(null),false);
  assert.equal(isRealDay(20261221),false);
});

test('every day validator in the app uses the one idiom',()=>{
  const files={
    'app/lib/domain.ts':'validDay',
    'app/lib/extensions.ts':'const date=',
    'app/lib/addons.ts':'const date=',
    'app/lib/guests.ts':'const date=',
    'app/lib/commercial.ts':'const day=',
  };
  for(const [file] of Object.entries(files)){
    const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.match(source,/isRealDay/,'%s takes its day check from the shared helper',file);
  }
  // The zod schemas that used a bare regex now refine with the same helper.
  for(const file of ['app/lib/announcements.ts','app/lib/coaches-shifts.ts']){
    const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.match(source,/isRealDay/,'%s refines with the shared helper',file);
  }
});
