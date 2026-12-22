import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {TRIAL_DAYS, licenseGrant, licenseState} from '../app/lib/licensing.ts';

// The free trial is 14 days (Ahmed, 22 December 2026). One constant decides it, so the number
// cannot drift between the calculation and the copy, and a stored licence keeps the end date it
// was given - this changes the end of a trial that starts now, never a row already written.

const now = '2026-12-22T15:00:00.000Z';
const trialLicense = {
  tenant_id: 't',
  plan_id: 'trial',
  mode: 'trial',
  status: 'pending',
  starts_at: '2026-12-01T00:00:00.000Z',
  ends_at: '2027-01-21T00:00:00.000Z',
  maintenance_until: null,
  limits: {branches: 1, members: 150, staff: 5},
  revision: 0,
};

test('the trial length is one named constant, and it is 14', () => {
  assert.equal(TRIAL_DAYS, 14);
});

test('a trial that starts now ends exactly 14 days later, by the date', () => {
  const granted = licenseGrant({...trialLicense, ends_at: null, status: 'pending'}, 'trial', now);
  assert.equal(granted.ends_at, '2027-01-05T15:00:00.000Z');
  assert.equal(
    (Date.parse(granted.ends_at) - Date.parse(now)) / 86400000,
    14,
    'the gap is 14 whole days, not "about two weeks"',
  );
});

test('a stored trial keeps the end date it was written with', () => {
  const state = licenseState(trialLicense, Date.parse(now));
  assert.equal(trialLicense.ends_at, '2027-01-21T00:00:00.000Z', 'reading a licence never rewrites it');
  assert.equal(state.writable, false, 'a pending trial is not writable, and that is unchanged by this');
});

test('no second copy of the trial length is typed anywhere in the app', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry === 'node_modules' || entry === '.next') continue;
        walk(full);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(entry)) continue;
      const text = readFileSync(full, 'utf8');
      // The number can be written in more than one shape, so the guard looks for the arithmetic
      // too: 30 days is 30*86400000, 30*24 hours, 30*24*60 minutes, and a bare `+ 30` on a date.
      for (const pattern of [
        /30\s*\*\s*86400000/,
        /86400000\s*\*\s*30/,
        /30\s*\*\s*24\b/,
        /24\s*\*\s*30\b/,
        /30\s*\*\s*24\s*\*\s*60/,
        /new Date\(nowMs\s*\+\s*30\b/,
        /TRIAL_DAYS\s*=\s*30/,
      ]) {
        if (pattern.test(text)) offenders.push(`${full} matches ${pattern}`);
      }
    }
  };
  walk('app');
  assert.deepEqual(offenders, [], 'a 30-day calculation outside TRIAL_DAYS would drift from the copy');
});
