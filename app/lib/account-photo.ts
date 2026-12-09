// The account photo is a data URL or a provider address (Google/GitHub). Anything that is
// not a real string means "we do not have it yet", so the avatar must ask the account
// endpoint instead of painting an initial. An explicit null used to be treated as an
// answer, which is why a signed-in owner saw a plain "A" instead of their Google picture.
export function photoNeedsFetch(photo?: string | null): boolean {
  return typeof photo !== 'string' || !photo.trim();
}
