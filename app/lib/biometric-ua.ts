// Which user agents belong to one of our own Android shells.
//
// The bridge that answers `/__gymeg/biometric/*` exists only inside those shells, so the sign-in
// screens ask for it only when the shell announced itself. Two things went wrong with that test
// and both cost the fingerprint button:
//
//   1. The marker changed with the GymEG rename: the shipped shells send `GymEG…Android`, the
//      first ones sent `GymOS…Android`, and a page that matched only one of them silently stopped
//      probing (18 December 2026).
//   2. Each page matched only its own app's marker, so a manager or support shell that opens a
//      member page (and the other way round) got no probe at all.
//
// One list, used by every screen, removes both: any of our shells on any of our pages counts.
// The names below are the ones the published APKs actually send, read from the APKs themselves:
//   GymEGMembersAndroid/1.1.8 · GymEGManagerAndroid/1.1.9 · GymEGSupportAndroid/1.0.8
// The older `GymOS…` names stay accepted so a device that has not updated keeps its button.
export const GYMEG_SHELL_UA =
  /Gym(?:OS|EG)(?:Members?|Manager|Support)Android/i;

export function isGymegShell(userAgent: string) {
  return GYMEG_SHELL_UA.test(userAgent);
}
