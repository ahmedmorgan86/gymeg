import Link from 'next/link';
import {Menu} from 'lucide-react';
import styles from './public-site.module.css';

/* Under 718px the header's inline nav is hidden and this menu button replaces it. Every public page
   needs it: the downloads page kept the hidden nav and no replacement, so a phone could reach
   nothing but the language button (audit 2026-12-17). The panel lists the same links the page's own
   nav carries, so the two never drift apart. */
export default function PublicMobileNav({label, items}: {label: string; items: {href: string; label: string; current?: boolean}[]}) {
  return (
    <details className={styles.mobileNav}>
      <summary aria-label={label}><Menu size={20}/></summary>
      <div className={styles.mobileNavPanel}>
        {items.map((item) => (
          <Link key={item.href} href={item.href} aria-current={item.current ? 'page' : undefined}>{item.label}</Link>
        ))}
      </div>
    </details>
  );
}
