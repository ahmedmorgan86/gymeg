import {PGlite} from '@electric-sql/pglite';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {bootstrapDb} from './tests/db-bootstrap-helpers.mjs';

const t0 = Date.now();
const db = await bootstrapDb();
console.log('bootstrapped in', Math.round((Date.now()-t0)/1000), 's');
const server = new PGLiteSocketServer({db, port: 5433, host: '127.0.0.1'});
await server.start();
console.log('listening on 5433');
process.on('SIGTERM', async () => { await server.stop(); await db.close(); process.exit(0); });
setInterval(()=>{}, 1<<30);
