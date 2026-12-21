// The Arabic counterpart of /en/about. Until now /about was a permanent redirect to the home
// page, so the only "about" address the site answered was the English one; an Arabic visitor
// following an about link landed on the home page instead. Same content as /en/about, in Arabic,
// and nothing added: this page owns no copy of its own, it renders the same public site component
// the Arabic home page renders, so it cannot claim anything the rest of the site does not already
// say. Same revalidate window as /en/about.
export const revalidate=300;
import {publicMetadata} from '../lib/seo';
import PublicSite from '../public-site';
import {publishedPlans} from '../lib/public-plans';
export const metadata=publicMetadata();
export default async function About(){return <PublicSite en={false} plans={await publishedPlans()}/>;}
