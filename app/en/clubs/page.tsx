import {redirect} from 'next/navigation';

// Same reason as /en/sign-in: /clubs exists, /en/clubs was a 404 while every neighbouring
// English page (/en/pricing, /en/faq, /en/about) is real. Redirect, do not duplicate.
export const dynamic = 'force-dynamic';

export default function Page(){
  redirect('/clubs?lang=en');
}
