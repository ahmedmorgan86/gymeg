import type {Metadata} from 'next';
import AeoPageView, {aeoMetadata, findPage} from '../../aeo-page';
type Props = {params: Promise<Record<string, never>>};
export async function generateMetadata(): Promise<Metadata> {
  const page = findPage('', '/automatic-whatsapp-renewal-reminders');
  return page ? aeoMetadata(page, true) : {};
}
export default function Page() {
  return <AeoPageView page={findPage('', '/automatic-whatsapp-renewal-reminders')} en={true}/>;
}
