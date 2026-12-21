"use client";
import {useEffect, useRef} from 'react';
import {
  ATTRIBUTION_STORAGE_KEY,
  buildPayload,
  captureAttribution,
  classifyHref,
  dispatchMeasure,
  eventForMeasureAttribute,
  mergeFirstTouch,
  pageViewEvent,
  parseStoredAttribution,
  type Attribution,
  type MeasureWindow,
} from './lib/public-measurement';

// Mounted on the public surfaces only (home, pricing, features, answer pages),
// beside PublicFx. One delegated click listener covers every trial, WhatsApp
// and pricing link on the page, so new CTAs are measured by their href alone
// and no button needs its own handler. See lib/public-measurement.ts for what
// is captured and where events go; nothing is sent anywhere until a vendor
// script is installed by a later change.
export default function PublicMeasurement() {
  const attribution = useRef<Attribution>({});

  useEffect(() => {
    const now = new Date();
    const incoming = captureAttribution({
      search: window.location.search,
      referrer: document.referrer,
      ownHost: window.location.hostname,
      landingPath: window.location.pathname,
      now,
    });
    let stored: Attribution | null = null;
    try {
      stored = parseStoredAttribution(window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY));
    } catch { /* private mode: measure this visit, remember nothing */ }
    attribution.current = mergeFirstTouch(stored, incoming, now);
    try {
      window.localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(attribution.current));
    } catch { /* as above */ }
    // Left readable for the sign-up flow to attach to a registration later;
    // it holds campaign labels only, never anything about the person.
    (window as unknown as {gymegAttribution?: Attribution}).gymegAttribution = attribution.current;
  }, []);

  useEffect(() => {
    // Read the path from the location instead of next/navigation: the public
    // surfaces are full page loads; this also keeps the component importable
    // by the language tests that stub next/navigation minimally.
    const pathname = window.location.pathname;
    dispatchMeasure(window as MeasureWindow, buildPayload({
      event: pageViewEvent(pathname),
      pagePath: pathname,
      pageLang: document.documentElement.lang,
      attribution: attribution.current,
    }));
  }, []);

  useEffect(() => {
    const onClick = (click: MouseEvent) => {
      const target = click.target instanceof Element ? click.target : null;
      const marked = target?.closest<HTMLElement>('[data-measure]');
      const link = target?.closest<HTMLAnchorElement>('a[href]');
      const event = eventForMeasureAttribute(marked?.dataset.measure ?? null)
        ?? (link ? classifyHref(link.getAttribute('href') ?? '', window.location.href) : null);
      if (!event) return;
      const plan = marked?.dataset.measurePlan
        ?? link?.dataset.measurePlan
        ?? link?.closest<HTMLElement>('[data-plan]')?.dataset.plan;
      dispatchMeasure(window as MeasureWindow, buildPayload({
        event,
        pagePath: window.location.pathname,
        pageLang: document.documentElement.lang,
        plan,
        billingCycle: marked?.dataset.measureCycle,
        attribution: attribution.current,
      }));
    };
    document.addEventListener('click', onClick, {capture: true});
    return () => document.removeEventListener('click', onClick, {capture: true});
  }, []);

  return null;
}
