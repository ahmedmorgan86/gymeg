// The English home page. It used to redirect to /en/about, so anyone who asked for /en landed on
// the about view instead of the page the Arabic site shows at its root.
export const revalidate = 300;
import {publicMetadata} from '../lib/seo';
import PublicSite from '../public-site';
export const metadata = publicMetadata(true);
export default function EnglishHome() {
  return <PublicSite en />;
}
