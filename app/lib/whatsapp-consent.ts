// Whether one member agreed to receive WhatsApp messages.
//
// The manual send asks this single question, and the answer used to cost the whole club:
// readSpaceCore loads every collection and every state, which on a live club made one send take
// about six seconds before anything was even queued. One indexed row answers the same question.
//
// The rule is the one that was already in place, kept in one place so both paths make it: a member
// counts as agreeing only when the flag is literally true. No member, no whatsapp object, or no
// flag all mean "not agreed", exactly as before. A row that cannot answer (no entity storage, a
// member the entity table does not hold, a payload without the flag) says null, and the caller
// falls back to the full state instead of guessing.

type ConsentState = { members?: { id: string; whatsapp?: { enabled?: boolean } }[] };

/** The decision the manual send made from the whole club state. */
export function consentFromClubState(state: ConsentState, memberId: string): boolean {
  return state.members?.find((m) => m.id === memberId)?.whatsapp?.enabled === true;
}

/** The same decision from the one-row read: true, false, or null when the row cannot answer. */
export function consentFromRow(enabled: string | null | undefined): boolean | null {
  if (enabled === 'true') return true;
  if (enabled === 'false') return false;
  return null;
}
