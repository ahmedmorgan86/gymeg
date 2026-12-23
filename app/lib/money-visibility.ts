/**
 * Who may see money at all.
 *
 * This lives on its own, apart from workspace-packet, because the console is a client component and
 * the packet is server code that hashes with node:crypto. Importing the rule from the packet dragged
 * the whole module - and node:crypto with it - into the browser bundle, which is what broke the
 * build on 24 December. The rule is one small function and belongs where both sides can reach it.
 */
export const MONEY_GRANTS=['payment.add','invoice.pay','member.register'] as const;
export function moneyVisible(role:string,grants:readonly string[]=[]):boolean{
  if(role==='coach')return false;
  if(role==='reception')return grants.some(g=>MONEY_GRANTS.includes(g as (typeof MONEY_GRANTS)[number]));
  return true;
}
