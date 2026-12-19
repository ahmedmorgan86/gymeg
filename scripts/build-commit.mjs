// The commit a build was made from.
//
// It is resolved once, in the directory being built, and inlined into the artefact by
// next.config.ts. The running process reads that baked value and never the environment it
// happens to be started with, so a container recreated with an older env file cannot make a
// live build claim a commit it was not built from. That is what happened on the standby on
// 17 Dec: the served build answered with a field added in a later commit while /api/version
// reported the previous one.
/**
 * @param {{gitSha?: string | null, env?: Record<string, string | undefined>}} [input]
 * @returns {string}
 */
export function resolveBuildCommit({ gitSha, env = {} } = {}) {
  const fromGit = String(gitSha ?? '').trim();
  if (fromGit) return fromGit;
  // No git in the build directory: fall back to what the build host says it is building.
  const named = env.VERCEL_GIT_COMMIT_SHA || env.VERCEL_DEPLOYMENT_ID || env.NEXT_DEPLOYMENT_ID || '';
  return String(named).trim() || 'local';
}
