import {rootCertificates} from 'node:tls';
import {SUPABASE_CA_CHAIN} from '../../certs/supabase-ca-chain.ts';

/**
 * TLS and URL hardening for every Postgres connection the app opens.
 *
 * It lives in its own module because the failover layer opens a second pool (the
 * mirror) with the same rules, and database.ts imports the failover layer: keeping
 * the shared configuration here avoids a circular import between the two.
 */
export function databaseSecurityConfig(rawUrl:string,nodeEnv=process.env.NODE_ENV){
  const url=new URL(rawUrl);
  const isLocal=url.hostname==='localhost'||url.hostname==='127.0.0.1';
  if(isLocal&&nodeEnv==='production'&&process.env.GYMOS_ALLOW_LOCAL_DB!=='1')throw new Error('Production must use a managed TLS database, not localhost');
  // pg re-parses the connection string AFTER merging our config object, so any
  // ssl-related query parameter (sslmode/ssl/sslrootcert/...) replaces the hardened
  // ssl object below with a bare `{}` — system root CAs only. The database certificate
  // is issued by a private CA (Supabase Root), so verification then always fails and
  // every request returns 503. Strip those parameters so our TLS settings always win.
  for(const param of ['sslmode','ssl','sslrootcert','sslcert','sslkey','sslnegotiation'])url.searchParams.delete(param);
  // System roots everywhere; the Supabase private root is added only for
  // Supabase-managed hosts (the pooler's certificate chains to it). The PEM
  // is an imported module so the serverless bundle always includes it - a
  // cwd-relative file read is not guaranteed to be packaged.
  const isSupabase=/\.supabase\.(co|com)$/.test(url.hostname.toLowerCase());
  const ssl=isLocal?undefined:{rejectUnauthorized:true,ca:isSupabase?[...rootCertificates,SUPABASE_CA_CHAIN]:[...rootCertificates]};
  return {url,ssl};
}
