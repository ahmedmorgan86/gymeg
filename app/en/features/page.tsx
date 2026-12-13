// Same window as the pricing pages: a prerendered marketing page must not outlive the
// deploy that changed it, and these pages carry claims (prices, payment methods) that
// have to match the rest of the site within minutes, not until the next deploy.
export const revalidate=300;
import {featureMetadata} from '../../lib/seo';
import FeaturesSite from '../../features/features-site';
export const metadata=featureMetadata(true);
export default function FeaturesEn(){return <FeaturesSite en/>;}
