// Test-only double for the one module app/lib/member-device.ts reaches out to.
let pool = null;

export function __setPool(next) {
  pool = next;
}

export function getPool() {
  if (!pool) throw new Error('test did not install a pool');
  return pool;
}
