import type {Metadata} from 'next';
import AeoPageView, {aeoMetadata, findPage} from '../../aeo-page';
type Props = {params: Promise<Record<string, never>>};
export async function generateMetadata(): Promise<Metadata> {
  const page = findPage('', '/cheapest-gym-management-egypt');
  return page ? aeoMetadata(page, true) : {};
}
export default function Page() {
  return <AeoPageView page={findPage('', '/cheapest-gym-management-egypt')} en={true}/>;
}
