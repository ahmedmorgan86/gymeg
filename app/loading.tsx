import styles from './loading.module.css';

// Shown while a public route is being prepared. It mirrors the header height and the text
// column of the pages themselves, so the switch is a fill-in rather than a jump.
export default function Loading() {
  return (
    <div className={styles.page} role="status" aria-live="polite" aria-label="جارٍ التحميل / Loading">
      <div className={styles.header}>
        <span className={`${styles.brand} ${styles.skeleton}`} />
        <div className={styles.nav}>
          <span className={styles.skeleton} />
          <span className={styles.skeleton} />
          <span className={styles.skeleton} />
          <span className={styles.skeleton} />
        </div>
      </div>
      <div className={styles.column}>
        <div className={`${styles.title} ${styles.skeleton}`} />
        <div className={`${styles.line} ${styles.skeleton}`} />
        <div className={`${styles.line} ${styles.skeleton}`} />
        <div className={`${styles.line} ${styles.skeleton}`} />
      </div>
    </div>
  );
}
