export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Stamped per deployment so an open tab can tell when a newer build is live.
const build = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || process.env.NEXT_DEPLOYMENT_ID || '';

export async function GET() {
  return Response.json({ build }, { headers: { 'Cache-Control': 'no-store' } });
}
