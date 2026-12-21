// Why a mutation was refused.
//
// mutate() answers a boolean, and every caller reads it as «did it happen». That answer is
// only half of what a person needs: on 2026-12-18 «حذف زيارة» closed its dialog with the
// visit still on the record, because a refusal that never reached the server and never said
// why is indistinguishable from success. The reason is recorded here as well as the boolean,
// so a caller can say what went wrong without changing the shape every caller already uses.
export type MutationReason =
  | 'busy'
  | 'offline'
  | 'support'
  | 'licence'
  | 'forbidden'
  | 'server'
  | 'network';

export type MutationFailure = {reason: MutationReason; message: string};

let last: MutationFailure | null = null;

export function recordMutationFailure(failure: MutationFailure): void {
  last = failure;
}

export function lastMutationFailure(): MutationFailure | null {
  return last;
}

export function clearMutationFailure(): void {
  last = null;
}
