import {indexingAllowed,siteOrigin} from '../lib/seo.ts';
import {planPriceText as P} from '../lib/plan-catalogue.ts';

// A plain-text summary for the assistants that read a site before they answer a question
// about it. Every line is a fact the public pages already state: the product, the three
// plans with their real prices, the trial, how the payment works, and where to read more.
// Prices are formatted from plan-catalogue.ts, never typed here, so this file cannot
// advertise a number the pricing page does not. Nothing here is a claim the site does
// not make, and there is no customer count, no
// ranking and no promise about moving data in from a spreadsheet or a paper book.
export const dynamic='force-static';

export function GET(){
 const origin=siteOrigin();
 const body=indexingAllowed()?`# GymEG

GymEG is gym management software for gyms in Egypt. It runs on Windows, on the web and on Android, in Arabic and English.

What it does: members and memberships, attendance, collections, branches, staff roles and permissions, stock, training, WhatsApp messaging and reports.

## Plans
Prices in Egyptian pounds. Each plan is monthly or yearly, and the yearly price is the monthly price for ten months.

- Basic: ${P.basic.m} EGP per month, or ${P.basic.y} EGP per year. One branch, 150 members, 5 staff.
- Standard: ${P.standard.m} EGP per month, or ${P.standard.y} EGP per year. Two branches, 500 members, 20 staff.
- Pro: ${P.pro.m} EGP per month, or ${P.pro.y} EGP per year. Up to 100 branches, 10,000 members, 1,000 staff.

Every plan includes SMS messages. The plans differ in the number of branches, members and staff, and in Pulse, automatic WhatsApp and the access gates.

## Trial and payment
A 14-day free trial starts on the club's own data. No card is needed to start it, and nothing is charged before it ends. After the trial, payment is by InstaPay transfer or by wallet.

## Pages
- Home (Arabic): ${origin}/
- Home (English): ${origin}/en/about
- Features (Arabic): ${origin}/features
- Features (English): ${origin}/en/features
- Pricing (Arabic): ${origin}/pricing
- Pricing (English): ${origin}/en/pricing
- Start a trial: ${origin}/demo
- Terms: ${origin}/terms
- Privacy: ${origin}/privacy
`: '';

 return new Response(body,{
  headers:{
   'Content-Type':'text/plain; charset=utf-8',
   'Cache-Control':'public, max-age=3600',
   'X-Robots-Tag':'noindex',
  },
 });
}
