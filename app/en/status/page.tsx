import type {Metadata} from 'next';
import StatusPage from '../../status/page';

// The English address of the same internal page. /status already reads ?lang=en; this is the
// path an English reader types. Kept out of the sitemap and out of the index like its Arabic
// sibling, so the public pages the site advertises do not change.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'GymEG — Status',
  robots: {index: false, follow: false},
};

export default async function EnglishStatus() {
  return StatusPage({searchParams: Promise.resolve({lang: 'en'})});
}
