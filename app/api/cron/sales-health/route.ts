import {salesHealth} from '../../../lib/sales-health';
export const dynamic='force-dynamic';
/** The health read where the cron paths already pass their Authorization header. */
export async function GET(request:Request){return salesHealth(request);}
