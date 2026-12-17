// Inlined into the artefact at build time by next.config.ts (`env: {GYMOS_BUILD_SHA}`), which
// resolves the commit from the checkout being built. The route reads this baked value and never
// the environment the process happens to be started with, so a host that carries an older value
// cannot make a live build report a commit it was not built from.
export const BUILD_SHA: string = process.env.GYMOS_BUILD_SHA || 'unknown';
