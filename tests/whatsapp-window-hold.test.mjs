import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {registerHooks} from 'node:module';
registerHooks({
 resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},
 load(url,c,n){return n(url,c);}
});
const {automatedRowWindowOk} = await import('../app/lib/whatsapp-quiet-hours.ts');

// The predicate under test is the one the worker pull route puts on its SELECT. Only the
// columns it reads are created here, so this is a test of the decision, not of the schema:
// an automated row is takeable only when the club's settings row was found AND its window
// is open; a manual row is never held by the window.
const hourIn = (timeZone) => Number(new Intl.DateTimeFormat('en-GB', {timeZone, hour: '2-digit', hourCycle: 'h23'}).format(new Date()));
const TZ = 'Africa/Cairo';

async function fresh() {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA gymos;
    CREATE TABLE gymos.gym_states (user_id text PRIMARY KEY, payload jsonb NOT NULL DEFAULT '{}'::jsonb);
    CREATE TABLE gymos.whatsapp_outbox (
      id text PRIMARY KEY, owner_id text NOT NULL, branch text NOT NULL DEFAULT 'main',
      provider text NOT NULL DEFAULT 'meta', status text NOT NULL DEFAULT 'pending',
      scheduled_at timestamptz NOT NULL DEFAULT now(), message_type text NOT NULL DEFAULT 'rule',
      payload jsonb NOT NULL DEFAULT '{}'::jsonb
    );
  `);
  return db;
}

const dueRow = (db, id, {messageType = 'rule', payload = {rule: 'r1'}} = {}) => db.query(
  `INSERT INTO gymos.whatsapp_outbox(id, owner_id, provider, status, scheduled_at, message_type, payload)
   VALUES ($1, 'owner-a', 'wppconnect', 'pending', now() - interval '5 minutes', $2, $3::jsonb)`,
  [id, messageType, JSON.stringify(payload)],
);

const pull = (db) => db.query(`
  SELECT o.id FROM gymos.whatsapp_outbox o
  LEFT JOIN gymos.gym_states s ON s.user_id = o.owner_id
  WHERE o.provider = 'wppconnect' AND o.status = 'pending' AND o.scheduled_at <= now()
    AND ${automatedRowWindowOk('o', 's')}
`);

test('an automated row is held when the club settings row is missing, and sent when the window is open', async () => {
  const db = await fresh();
  try {
    await dueRow(db, 'no-settings');
    assert.equal((await pull(db)).rows.length, 0, 'no settings row: the automated row is held');

    const hour = hourIn(TZ);
    // A one-hour window that contains the current hour, and one that does not.
    await db.query(
      `INSERT INTO gymos.gym_states(user_id, payload) VALUES ('owner-a', $1::jsonb)`,
      [JSON.stringify({settings: {timezone: TZ, whatsappQuietHours: {start: hour, end: hour + 1}}})],
    );
    assert.equal((await pull(db)).rows.length, 1, 'settings row with an open window: the row is takeable');

    const closedStart = (hour + 1) % 24;
    await db.query(
      `UPDATE gymos.gym_states SET payload = $1::jsonb WHERE user_id = 'owner-a'`,
      [JSON.stringify({settings: {timezone: TZ, whatsappQuietHours: {start: closedStart, end: closedStart + 1}}})],
    );
    assert.equal((await pull(db)).rows.length, 0, 'settings row with a closed window: the row is held');

    await db.query(
      `UPDATE gymos.gym_states SET payload = $1::jsonb WHERE user_id = 'owner-a'`,
      [JSON.stringify({settings: {timezone: TZ}})],
    );
    assert.equal((await pull(db)).rows.length, 1, 'settings row with no window saved: the whole day is open');
  } finally {
    await db.close();
  }
});

test('a manual row is never held by the window, and never needs the settings row', async () => {
  const db = await fresh();
  try {
    await dueRow(db, 'manual', {messageType: 'manual', payload: {source: 'staff', text: 'hello'}});
    assert.equal((await pull(db)).rows.length, 1, 'no settings row: a manual row still goes');
  } finally {
    await db.close();
  }
});
