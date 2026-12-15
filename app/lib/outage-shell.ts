/**
 * The offline shell, prepared once per outage.
 *
 * The shell is what lets a reload during the *next* outage open the app at all, so it is prepared
 * on the first successful load after an outage starts, before the queue drains, and once. It does
 * nothing for the outage that just ended.
 *
 * It is deliberately independent of the offline copy preference: that switch still governs the
 * cached packet and the offline copy, and only the user turns it on. Preparing the shell must not
 * turn it on for them.
 */
export function shellLatch() {
  let owed = false;
  let taken = false;
  return {
    /** An outage began. Nothing is owed yet; the next recovery owes one preparation. */
    beginOutage() {
      owed = false;
      taken = false;
    },
    /** The first successful load after that outage: one preparation is now owed. */
    recovered() {
      if (!taken) owed = true;
    },
    /** True exactly once per outage, and only after a recovery. */
    take() {
      if (!owed || taken) return false;
      taken = true;
      owed = false;
      return true;
    },
    /** A preparation is owed and not yet taken. */
    get owed() {
      return owed;
    },
  };
}

export type ShellLatch = ReturnType<typeof shellLatch>;
