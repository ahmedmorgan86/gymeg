import {test} from 'node:test';import assert from 'node:assert/strict';
import {diskSpace,DISK_WARN_FREE_SHARE,DISK_DANGER_FREE_SHARE} from '../app/lib/disk-space.ts';
// One gigabyte of 1 KiB blocks, with `free` blocks available to the process.
const fs=(free)=>({blocks:1024*1024,bsize:1024,bfree:free,bavail:free});
test('the numbers are the filesystem, not a guess',()=>{
  const d=diskSpace('/',fs(512*1024));
  assert.equal(d.totalBytes,1024*1024*1024);
  assert.equal(d.freeBytes,512*1024*1024);
  assert.equal(d.usedBytes,512*1024*1024);
  assert.equal(d.freePercent,50);
  assert.equal(d.level,'ok');
});
test('warning under 15% free, danger under 7%',()=>{
  assert.equal(DISK_WARN_FREE_SHARE,0.15); assert.equal(DISK_DANGER_FREE_SHARE,0.07);
  assert.equal(diskSpace('/',fs(Math.ceil(0.15*1024*1024))).level,'ok');
  assert.equal(diskSpace('/',fs(Math.floor(0.149*1024*1024))).level,'warning');
  assert.equal(diskSpace('/',fs(Math.ceil(0.07*1024*1024))).level,'warning');
  assert.equal(diskSpace('/',fs(Math.floor(0.069*1024*1024))).level,'danger');
  assert.equal(diskSpace('/',fs(0)).level,'danger');
});
test('a filesystem that cannot be read is not a false alarm',()=>{
  const d=diskSpace('/',{blocks:0,bsize:0,bfree:0,bavail:0});
  assert.equal(d.totalBytes,0); assert.equal(d.freePercent,0); assert.equal(d.level,'ok');
});
