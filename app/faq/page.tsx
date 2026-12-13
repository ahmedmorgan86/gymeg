import type {Metadata} from 'next';
import AeoPageView, {aeoMetadata, findPage} from '../aeo-page';
type Props = {params: Promise<Record<string, never>>};
export async function generateMetadata(): Promise<Metadata> {
  const page = findPage('', '/faq');
  return page ? aeoMetadata(page, false) : {};
}
export default function Page() {
  return <AeoPageView page={findPage('', '/faq')} en={false}/>;
}
