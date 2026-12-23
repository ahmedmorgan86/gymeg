/**
 * The auth base the app's own server code calls.
 *
 * NEXT_PUBLIC_SUPABASE_URL is the project's public address, and the browser bundle needs it: the
 * browser must keep talking to gymeg.com. Server code does not. When it uses the public address,
 * every session check leaves the box, crosses Cloudflare, comes back through Caddy into GoTrue on
 * the same machine, and bills a Worker invocation for a service that never left.
 *
 * GYMEG_SUPABASE_AUTH_URL is the same GoTrue, reached locally, written as the base its paths hang
 * off - so it ends in `/auth/v1` only if the address it names expects that prefix. On this box
 * Caddy's public route strips `/auth/v1` before GoTrue sees it, so the local value is GoTrue's own
 * base (`http://127.0.0.1:9999`) and no second proxy is needed. That is why this variable carries
 * the full auth base rather than a project URL: the two addresses do not share a path shape.
 *
 * Unset, this returns the public base and behaviour is exactly what it was.
 */
export function supabaseAuthBase(env: NodeJS.ProcessEnv = process.env): string | null {
  const configured = (env.GYMEG_SUPABASE_AUTH_URL ?? '').trim();
  if (configured) return configured.replace(/\/+$/, '');
  const projectUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  if (!projectUrl) return null;
  return projectUrl.replace(/\/+$/, '') + '/auth/v1';
}
