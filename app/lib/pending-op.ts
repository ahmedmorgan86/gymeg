// A queued operation keeps its requestId across a reload.
//
// The server dedupes on user id + requestId: the same operation under the same id is answered
// replay and applies nothing. The client used to mint that id in memory only, so a reload - or the
// same operation retried after a different staff member signed in on the device - produced a new
// id and the server saw a genuine second write. A queued cash payment could be taken twice.
export type PendingOp = { json: string; id: string; revision: number };

const key = (owner: string) => 'gymos.pending-op:' + owner;

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

/** The queued operation for this club, if one was left behind by a previous page. */
export function readPendingOp(store: Store, owner: string): PendingOp | null {
  try {
    const raw = store.getItem(key(owner));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PendingOp>;
    if (typeof value?.json !== 'string' || typeof value?.id !== 'string' || !Number.isSafeInteger(value?.revision)) return null;
    return { json: value.json, id: value.id, revision: value.revision as number };
  } catch {
    return null;
  }
}

/** Keep the queued operation, or clear it once it has been applied. */
export function writePendingOp(store: Store, owner: string, value: PendingOp | null) {
  try {
    if (value) store.setItem(key(owner), JSON.stringify(value));
    else store.removeItem(key(owner));
  } catch {
    /* a browser that refuses storage still works; it just cannot survive a reload */
  }
}

/** The id to send with this operation: the one already queued for it, or a fresh one. */
export function requestIdFor(pending: PendingOp | null, json: string, mint: () => string): string {
  return pending && pending.json === json ? pending.id : mint();
}

/** The same queued operation, re-stamped for a newer revision after a conflict. The id is kept:
 *  a conflict means the server applied nothing, so the retry is the same write and must carry the
 *  same id - minting a new one here would turn a retry into a second payment. */
export function rebasePendingOp(pending: PendingOp, revision: number): PendingOp {
  return { json: pending.json, id: pending.id, revision };
}
