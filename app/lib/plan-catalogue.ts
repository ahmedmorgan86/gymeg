// The published prices, in one place. Every page that prints a price formats these numbers
// instead of writing its own, because a landing page and the pricing page drifting apart is a
// price the visitor is told twice and charged once.
//
// The pricing page reads the owner's live catalogue from the database (public-plans.ts) and
// falls back to these amounts; static copy - landing pages, FAQ answers, metadata - has no
// request to read the database from, so it formats these. Change a price here and the fallback
// and the static copy move together.
export type CataloguePrice={monthlyMinor:number;annualMinor:number;extraBranchMinor:number};
export const cataloguePrices:Record<'basic'|'standard'|'pro',CataloguePrice>={
 basic:{monthlyMinor:50000,annualMinor:500000,extraBranchMinor:40000},
 standard:{monthlyMinor:95000,annualMinor:950000,extraBranchMinor:40000},
 pro:{monthlyMinor:190000,annualMinor:1900000,extraBranchMinor:40000},
};
const egp=(minor:number)=>Math.round(minor/100).toLocaleString('en-US');
const row=(id:'basic'|'standard'|'pro')=>({m:egp(cataloguePrices[id].monthlyMinor),y:egp(cataloguePrices[id].annualMinor)});
export const planPriceText={
 basic:row('basic'),
 standard:row('standard'),
 pro:row('pro'),
 extraBranch:egp(cataloguePrices.basic.extraBranchMinor),
};
