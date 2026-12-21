import {salesHealth} from '../../../lib/sales-health';
export const dynamic='force-dynamic';
/** Kept as a second door: /api/cron/sales-health is the one that works through gymeg.com. */
export async function GET(request:Request){return salesHealth(request);}
