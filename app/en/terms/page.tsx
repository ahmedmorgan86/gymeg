import LegalPage from '../../legal-page';
import {legalMetadata} from '../../lib/seo';

// The English terms are a real page with an English document, not the Arabic page flipped by a
// script: crawlers and assistants read the served HTML, so lang and dir have to be in it.
export const revalidate = 300;
export const metadata = legalMetadata('terms', true);

export default function EnglishTerms() {
  return <LegalPage kind="terms" en />;
}
