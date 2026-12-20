import Link from 'next/link';
import styles from '../loading.module.css';

// The English route skeleton. Without this file the /en segment inherited app/loading.tsx, which is
// written in Arabic: a visitor opening /en/pricing saw "GymEG — نظام إدارة الجيم" and an Arabic menu
// painted for about 240ms before the English page arrived (measured 20 December, 390x844). The
// skeleton is now the page's own language from the first paint, not corrected afterwards.
export default function LoadingEn() {
  return (
    <div className={styles.page} role="status" aria-live="polite" aria-label="Loading / جارٍ التحميل">
      <header className={styles.header}>
        <Link href="/en" className={styles.brand}>GymEG</Link>
        <nav className={styles.nav} aria-label="Main menu">
          <Link href="/en/features">Features</Link>
          <Link href="/en/pricing">Pricing</Link>
          <Link href="/sign-in?lang=en">Sign in</Link>
        </nav>
        <details className={styles.menu}>
          <summary aria-label="Menu">☰</summary>
          <div className={styles.menuList}>
            <Link href="/en/features">Features</Link>
            <Link href="/en/pricing">Pricing</Link>
            <Link href="/sign-in?lang=en">Sign in</Link>
          </div>
        </details>
      </header>
      <main className={styles.column}>
        <div className={styles.title} aria-hidden="true">GymEG — Gym management system</div>
        <div className={`${styles.line} ${styles.skeleton}`} />
        <div className={`${styles.line} ${styles.skeleton}`} />
        <div className={`${styles.line} ${styles.skeleton}`} />
      </main>
    </div>
  );
}
