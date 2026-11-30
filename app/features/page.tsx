import {featureMetadata} from '../lib/seo';
import FeaturesSite from './features-site';
export const metadata=featureMetadata(false);
export default function Features(){return <FeaturesSite en={false}/>;}
