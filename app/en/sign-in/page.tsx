import {redirect} from 'next/navigation';

// The English sign-in is served by /sign-in?lang=en, and every other English page on the site
// lives under /en (pricing, faq, about, features). A link built on that pattern - the one a
// customer follows to get in - landed on a 404 at the single page where they are trying to pay
// or log in. This route exists so the pattern holds; it redirects rather than duplicating the
// page, so there is still one sign-in screen.
export const dynamic = 'force-dynamic';

export default function Page(){
  redirect('/sign-in?lang=en');
}
