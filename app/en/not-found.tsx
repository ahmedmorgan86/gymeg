import NotFoundView from '../not-found-view';

// The root not-found.tsx answers in Arabic at every path, so an English address that does not exist
// returned <title>الصفحة غير موجودة — GymEG</title> under an English <h1> (measured on /en/contact,
// 25 December 2026). This one keeps the title in the language of the path.
export const metadata = {title: 'Page not found — GymEG'};

export default function NotFound() {
  return <NotFoundView />;
}
