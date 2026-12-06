import {siteOrigin} from './seo.ts';

// request.url is not the public address in production: a standalone build
// behind a reverse proxy reports its internal bind address
// (http://0.0.0.0:3000), and a deployment reached through another hostname
// reports that hostname. Absolute links the browser follows, and the
// redirect_uri registered with an identity provider, must use the public
// origin instead. Local development and unit tests keep the request origin.
const internal = (host: string) =>
  host === '' ||
  host === '0.0.0.0' ||
  host === '[::]' ||
  host === '::' ||
  /^127\./.test(host) ||
  /^10\./.test(host) ||
  /^192\.168\./.test(host) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(host);

function requestHost(request: Request) {
  const value = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';
  return value.split(',')[0]!.trim().toLowerCase();
}

export function publicOrigin(request: Request) {
  const site = new URL(siteOrigin());
  const host = requestHost(request);
  // The proxy's host header names the public site: prefer the configured
  // origin so the apex is used even when the request arrived by another name.
  if (host === site.host) return site.origin;
  const origin = new URL(request.url);
  if (!internal(origin.hostname) && !origin.hostname.endsWith('.vercel.app') && !origin.hostname.includes('.internal')) return origin.origin;
  return site.origin;
}

// Absolute public URL for a path, keeping the incoming query string.
export function publicUrl(request: Request, path: string) {
  const url = new URL(path, publicOrigin(request));
  url.search = new URL(request.url).search;
  return url;
}
