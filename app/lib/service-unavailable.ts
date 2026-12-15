/**
 * The one honest outage state, raised by any layer that cannot reach a service it needs.
 *
 * It exists as its own type so a route can tell "the service is down" from "the user is not
 * signed in" (401) and from "this request was invalid" (400). Before this type, a Supabase Auth
 * failure of any kind reached the route as `null` from `context()`, which every route answered
 * with 401, and the client answered a 401 by redirecting to /sign-in: an outage logged people out.
 */
export class ServiceUnavailable extends Error {
  readonly code='unavailable';
  readonly reason='service';
  readonly retryAfter:number;
  constructor(retryAfter=30,cause?:unknown){
    super('service unavailable',{cause});
    this.name='ServiceUnavailable';
    this.retryAfter=retryAfter;
  }
}

export const isServiceUnavailable=(error:unknown):error is ServiceUnavailable=>error instanceof ServiceUnavailable;

/** The body every route answers with, so the client sees one shape. */
export const serviceUnavailableBody=(error:ServiceUnavailable)=>({error:'unavailable',reason:'service',retryAfter:error.retryAfter});
