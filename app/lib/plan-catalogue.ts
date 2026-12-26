// The published prices, in one place. Every page that prints a price formats these numbers
// instead of writing its own, because a landing page and the pricing page drifting apart is a
// price the visitor is told twice and charged once.
//
// The pricing page reads the owner's live catalogue from the database (public-plans.ts) and
// falls back to these amounts; static copy - landing pages, FAQ answers, metadata - has no
// request to read the database from, so it formats these. Change a price here and the fallback
// and the static copy move together.
//
// The price list Ahmed published on 25 December 2026: 450 / 990 / 2,190 a month, the year at ten
// months (4,500 / 9,900 / 21,900), and an extra branch at 400 on Standard and 350 on Pro. Basic
// does not sell an extra branch at all, so its extraBranchMinor is 0 and every screen that prints
// that line hides it when the amount is 0 rather than printing "0 EGP".
export type CataloguePrice={monthlyMinor:number;annualMinor:number;extraBranchMinor:number};
export const cataloguePrices:Record<'basic'|'standard'|'pro',CataloguePrice>={
 basic:{monthlyMinor:45000,annualMinor:450000,extraBranchMinor:0},
 standard:{monthlyMinor:99000,annualMinor:990000,extraBranchMinor:40000},
 pro:{monthlyMinor:219000,annualMinor:2190000,extraBranchMinor:35000},
};

// The limits beside the prices, for the same reason: the pricing page, the landing page copy, the
// llms.txt file and the trial all have to say the same numbers, and a hardcoded "500 members" in a
// paragraph is how the page and the catalogue disagree after a price change.
// `branches` is what the plan includes; `maxBranches` is the ceiling an extra branch can reach
// (Basic sells none, Standard stops at 4 and asks for Pro, Pro stops at 10 and asks for a custom
// quote). The licence keeps its own limits - see tenant_licenses.limits - so changing these never
// moves a club that is already running.
export type CatalogueLimits={branches:number;maxBranches:number;members:number;staff:number};
export const catalogueLimits:Record<'basic'|'standard'|'pro',CatalogueLimits>={
 basic:{branches:1,maxBranches:1,members:150,staff:5},
 standard:{branches:2,maxBranches:4,members:600,staff:20},
 pro:{branches:5,maxBranches:10,members:3000,staff:75},
};

const egp=(minor:number)=>Math.round(minor/100).toLocaleString('en-US');
const row=(id:'basic'|'standard'|'pro')=>({m:egp(cataloguePrices[id].monthlyMinor),y:egp(cataloguePrices[id].annualMinor)});
export const planPriceText={
 basic:row('basic'),
 standard:row('standard'),
 pro:row('pro'),
 // The two extra-branch prices are different amounts, so copy that prints one has to say which
 // plan it belongs to. `extraBranch` stays as the Standard amount for the sentences that predate
 // the split; anything new reads the plan's own extraBranchMinor.
 extraBranch:egp(cataloguePrices.standard.extraBranchMinor),
 extraBranchStandard:egp(cataloguePrices.standard.extraBranchMinor),
 extraBranchPro:egp(cataloguePrices.pro.extraBranchMinor),
};
export const planLimitText={
 basic:{branches:'1',members:'150',staff:'5'},
 standard:{branches:'2',members:'600',staff:'20'},
 pro:{branches:'5',members:'3,000',staff:'75'},
};
