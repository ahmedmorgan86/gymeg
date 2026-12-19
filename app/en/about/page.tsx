// Same window as the pricing pages: a prerendered marketing page must not outlive the
// deploy that changed it, and these pages carry claims (prices, payment methods) that
// have to match the rest of the site within minutes, not until the next deploy.
export const revalidate=300;
import {publicMetadata} from '../../lib/seo';
import PublicSite from '../../public-site';
import {publishedPlans} from '../../lib/public-plans';
export const metadata=publicMetadata(true);
export default async function About(){return <PublicSite en plans={await publishedPlans()}/>;}
