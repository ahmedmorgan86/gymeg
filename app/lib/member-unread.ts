// The member's unread badge rests on one number: the moment they last read the
// thread. It lives on the member record so every device agrees, and a phone that has
// never opened the thread still shows what is waiting for it.
export type ThreadMessage = {id:string;text:string;side:'staff'|'member';at:string};

export function latestStaffAt(messages: readonly ThreadMessage[]): string {
  let latest = '';
  for (const message of messages) if (message.side === 'staff' && message.at > latest) latest = message.at;
  return latest;
}

// The member record is the record; a device copy only covers a write that has not
// landed yet, so the later of the two is what the member has actually seen.
export function effectiveSeenAt(serverSeenAt: string, deviceSeenAt: string): string {
  return deviceSeenAt > serverSeenAt ? deviceSeenAt : serverSeenAt;
}

export function unreadStaffCount(messages: readonly ThreadMessage[], seenAt: string): number {
  let count = 0;
  for (const message of messages) if (message.side === 'staff' && (!seenAt || message.at > seenAt)) count += 1;
  return count;
}

// Reading the thread moves the marker to its newest staff message. Anywhere else the
// marker stays where it was, and that is what keeps an unread message unread.
export function nextSeenAt(messages: readonly ThreadMessage[], seenAt: string, reading: boolean): string {
  if (!reading) return seenAt;
  const latest = latestStaffAt(messages);
  return latest > seenAt ? latest : seenAt;
}
