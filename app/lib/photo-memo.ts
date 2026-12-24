/**
 * A member photo is fetched once per URL and then reused as a local blob URL.
 *
 * Measured on the live console (24 Dec QA): six member photos took 1.4-2.4 s each, and any
 * re-render inside that window started the request again, because every render handed the browser
 * the same /api/member-photo URL and the answer was still in flight. The module keeps the decoded
 * body, so a re-render paints from memory and asks for nothing. The key is the full URL, version
 * included, so a changed photo is a different key and still shows up.
 */
const done = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

export function peekPhoto(url: string): string | null {
  return done.get(url) ?? null;
}

export function loadPhoto(url: string): Promise<string> {
  const cached = done.get(url);
  if (cached) return Promise.resolve(cached);
  const running = inflight.get(url);
  if (running) return running;
  const run = fetch(url, {credentials: 'same-origin'})
    .then((response) => {
      if (!response.ok) throw new Error('photo ' + response.status);
      return response.blob();
    })
    .then((blob) => {
      const local = URL.createObjectURL(blob);
      done.set(url, local);
      inflight.delete(url);
      return local;
    })
    .catch((error) => {
      inflight.delete(url);
      throw error;
    });
  inflight.set(url, run);
  return run;
}
