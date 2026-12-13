import LegalPage from '../../legal-page';
import {legalMetadata} from '../../lib/seo';

export const revalidate = 300;
export const metadata = legalMetadata('privacy', true);

export default function EnglishPrivacy() {
  return <LegalPage kind="privacy" en />;
}
