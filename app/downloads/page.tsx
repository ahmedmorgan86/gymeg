import {redirect} from 'next/navigation';

// The app download links live on the home page's downloads section.
export const dynamic = 'force-dynamic';

export default function Downloads(){redirect('/#downloads');}
