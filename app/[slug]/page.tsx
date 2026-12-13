import type {Metadata} from 'next';
import AeoPageView, {aeoMetadata, findPage, staticParamsFor} from '../aeo-page';
export const dynamicParams = false;
export function generateStaticParams() { return staticParamsFor(); }
type Props = {params: Promise<{slug: string}>};
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const page = findPage('', (await params).slug);
  return page ? aeoMetadata(page, false) : {};
}
export default async function Page({params}: Props) {
  return <AeoPageView page={findPage('', (await params).slug)} en={false} />;
}
