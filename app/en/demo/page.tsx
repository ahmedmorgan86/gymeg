import {permanentRedirect} from 'next/navigation';

// The English trial page is /demo?lang=en - the same page the English home's trial button opens,
// and the one the smoke list already checks. This alias exists so a typed or shared /en/demo
// lands on that page instead of a 404. Nothing else lives here; the Arabic page at /demo stays
// the one that renders the trial.
export default function EnglishDemo() {
  permanentRedirect('/demo?lang=en');
}
