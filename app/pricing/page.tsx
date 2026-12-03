import {pricingMetadata} from '../lib/seo';
import {publishedPlans} from '../lib/public-plans';
import PricingSite from './pricing-site';
export const metadata=pricingMetadata(false);
// Prices come from the published catalogue, so the page is regenerated on a short cycle
// instead of being frozen at deploy time. A plan edit shows up within five minutes.
export const revalidate=300;
export default async function Pricing(){return <PricingSite en={false} plans={await publishedPlans()}/>;}
