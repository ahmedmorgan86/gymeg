"use client";
import { useEffect } from 'react';
import { installErrorReporter } from './lib/error-reporter';

/** Mounted once in the root layout, so every shell that loads the site reports. */
export default function ErrorReporter() {
  useEffect(() => installErrorReporter(), []);
  return null;
}
