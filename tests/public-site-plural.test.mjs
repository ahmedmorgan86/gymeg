import assert from 'node:assert/strict';
import test from 'node:test';
import {branchLabel} from '../app/lib/plan-labels.ts';

test('one branch is «الفرع», anything above it is «الفروع»', () => {
  assert.equal(branchLabel(1), 'الفرع: ');
  assert.equal(branchLabel(2), 'الفروع: ');
  assert.equal(branchLabel(3), 'الفروع: ');
  assert.equal(branchLabel(100), 'الفروع: ');
});
