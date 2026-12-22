"use client";
import { useEffect } from 'react';
import { installErrorReporter } from './lib/error-reporter';

/**
 * Mounted once in the root layout, so every shell that loads the site reports. The build that
 * served this document goes with every report: the board stamps the build the server is on when
 * it receives one, which for a tab on an older build is the newer one - the opposite of what a
 * reader needs to tell "stale tab" from "broken build".
 */
export default function ErrorReporter({servedBuild}:{servedBuild?:string}) {
  useEffect(() => installErrorReporter({clientBuild:servedBuild}), [servedBuild]);
  return null;
}
