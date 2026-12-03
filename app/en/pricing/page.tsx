import {pricingMetadata} from '../../lib/seo';
import {publishedPlans} from '../../lib/public-plans';
import PricingSite from '../../pricing/pricing-site';
export const metadata=pricingMetadata(true);
export const revalidate=300;
export default async function PricingEn(){return <PricingSite en plans={await publishedPlans()}/>;}
