/**
 * Which auth server URL the app's own server code uses.
 *
 * NEXT_PUBLIC_SUPABASE_URL points at the public domain, because the browser bundle needs it and the
 * browser must keep talking to gymeg.com. Server code has no such need: when it uses the public
 * address, every session check leaves the box, crosses Cloudflare, comes back through Caddy into
 * GoTrue on the same machine, and bills a Worker invocation for a service that is already here.
 *
 * GYMEG_SUPABASE_SERVER_URL is that same auth server on the box's own network. It is server-only
 * (no NEXT_PUBLIC_ prefix, so it never reaches a browser bundle), and it is unset by default: with
 * nothing set, this falls back to the public URL and behaviour is exactly what it was.
 *
 * The value must be a base that serves the same `/auth/v1/...` paths - Supabase's own gateway
 * (Kong, port 8000) or whatever Caddy proxies to, not GoTrue's internal port unless that port serves
 * the same paths.
 */
export function supabaseServerUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const configured = (env.GYMEG_SUPABASE_SERVER_URL ?? '').trim();
  const publicUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const url = configured || publicUrl;
  return url ? url.replace(/\/+$/, '') : null;
}
