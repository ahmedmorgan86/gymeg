import Link from 'next/link';
import styles from './loading.module.css';

// The route skeleton: the real header shape and a real <h1>, so the first paint of a route
// already has the chrome a visitor reaches for. The grey bars below fill in when the page
// arrives.
export default function Loading() {
  return (
    <div className={styles.page} role="status" aria-live="polite" aria-label="جارٍ التحميل / Loading">
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>GymEG</Link>
        <nav className={styles.nav} aria-label="القائمة الرئيسية">
          <Link href="/features">المميزات</Link>
          <Link href="/pricing">الباقات</Link>
          <Link href="/sign-in">تسجيل الدخول</Link>
        </nav>
        <details className={styles.menu}>
          <summary aria-label="القائمة">☰</summary>
          <div className={styles.menuList}>
            <Link href="/features">المميزات</Link>
            <Link href="/pricing">الباقات</Link>
            <Link href="/sign-in">تسجيل الدخول</Link>
          </div>
        </details>
      </header>
      <main className={styles.column}>
        <div className={styles.title} aria-hidden="true">GymEG — نظام إدارة الجيم</div>
        <div className={`${styles.line} ${styles.skeleton}`} />
        <div className={`${styles.line} ${styles.skeleton}`} />
        <div className={`${styles.line} ${styles.skeleton}`} />
      </main>
    </div>
  );
}
