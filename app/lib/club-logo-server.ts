import {createHash} from 'node:crypto';

/**
 * The version a read carries instead of the club logo's bytes: the first 16 hex of the logo's
 * sha256, the same shape member photos already use for their URLs. Postgres computes the same
 * value in the statement that strips the logo; this is for the paths that hold the string.
 */
export function clubLogoVersion(logo:unknown):string|null{
  if(typeof logo!=='string'||!logo)return null;
  return createHash('sha256').update(logo).digest('hex').slice(0,16);
}
