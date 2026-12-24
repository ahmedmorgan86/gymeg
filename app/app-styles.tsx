'use client';
// The console's share of what used to be app/globals.css.
//
// Measured on the serving build: globals.css was 175,179 B of which 98% is console styling, and
// every public page downloaded all of it as one of five render-blocking stylesheets (33.6 KB
// gzipped, finishing at 3.3 s at 400 kbps). The public pages only ever matched 41 of its 1,826
// rules, so the file is now split: app/globals.css keeps what the public pages use (checked
// against the class names present on every public page, and against the selectors that match
// there, including their hover/focus states), and this file carries the rest.
//
// It is imported by a client component that the root layout renders only on non-public surfaces,
// so public pages never request it. The console gets it after buttons.css instead of before, which
// is why app-globals.css ends with the declarations from buttons.css that override it: re-asserting
// them keeps every computed value the console has today.
import './app-globals.css';
export default function AppStyles(){return null;}
