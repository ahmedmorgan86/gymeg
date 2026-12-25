import {headers} from 'next/headers';
import NotFoundView from './not-found-view';

// The path decides the language, the same way it does for every other public page: an address that
// does not exist must not switch language under the visitor. proxy.ts already sets x-gymeg-lang on
// every request (publicLanguage), so this needs no routing change and no second not-found surface.
// The view keeps setting the same title on the client; this one is what a crawler reads in the SSR
// HTML, which was Arabic on /en/ until 25 December 2026.
export async function generateMetadata() {
  const lang = (await headers()).get('x-gymeg-lang');
  return {title: lang === 'en' ? 'Page not found — GymEG' : 'الصفحة غير موجودة — GymEG'};
}

export default function NotFound() {
  return <NotFoundView />;
}
