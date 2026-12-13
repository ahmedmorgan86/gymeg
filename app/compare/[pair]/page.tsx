import type {Metadata} from 'next';
import AeoPageView, {aeoMetadata, findPage, staticParamsFor} from '../../aeo-page';
export const dynamicParams = false;
export function generateStaticParams() { return staticParamsFor('/compare'); }
type Props = {params: Promise<{pair: string}>};
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const page = findPage('/compare', (await params).pair);
  return page ? aeoMetadata(page, false) : {};
}
export default async function Page({params}: Props) {
  return <AeoPageView page={findPage('/compare', (await params).pair)} en={false} />;
}
