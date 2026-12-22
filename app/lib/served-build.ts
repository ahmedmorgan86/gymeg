/**
 * The build this process serves, written once.
 *
 * `/api/version` publishes it, and the root layout stamps the document with it, so a tab can
 * compare the build it was served against the build the server answers with now. Two copies of
 * this expression is how the two sides drift apart, and a guard that compares two builds is only
 * worth anything while they come from the same place.
 */
export function servedBuild(){
  return process.env.VERCEL_GIT_COMMIT_SHA||process.env.VERCEL_DEPLOYMENT_ID||process.env.NEXT_DEPLOYMENT_ID||'';
}
