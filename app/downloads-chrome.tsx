import Link from 'next/link';
import {Check, Monitor, ShieldCheck, Smartphone, Zap} from 'lucide-react';
import styles from './downloads-chrome.module.css';

// The two blocks his downloads board carries around the three app cards: the sync strip above them
// and, under them, the browser entrance with the compatibility row. The cards themselves stay in
// DownloadsSection, shared with the home page's #downloads block, so there is one set of cards and
// one set of links to keep correct.
export function DownloadsSync({en}: {en: boolean}) {
  const t = (ar: string, english: string) => (en ? english : ar);
  return (
      <p className={styles.sync}>
        <Zap size={16} aria-hidden="true"/>
        {t('جميع التطبيقات متصلة ومتزامنة تلقائيًا بلوحة واحدة', 'Every app is connected and syncs automatically with one dashboard')}
      </p>
  );
}

export function DownloadsAfter({en}: {en: boolean}) {
  const t = (ar: string, english: string) => (en ? english : ar);
  return (
    <>
      <div className={styles.browser}>
        <span>
          {t('يمكنك الدخول فورًا عبر المتصفح:', 'You can sign in straight from the browser:')}
          {' '}
          <b dir="ltr">app.gymeg.com</b>
        </span>
        <Link href={en ? '/sign-in?lang=en' : '/sign-in'}>
          {t('دخول المنصة عبر الويب', 'Open the platform on the web')}
        </Link>
      </div>
      <ul className={styles.compat} aria-label={t('الأنظمة المدعومة', 'Supported systems')}>
        <li><Monitor size={16}/>{t('ويندوز 10/11', 'Windows 10/11')}</li>
        <li><Smartphone size={16}/>{t('أندرويد 8.0+', 'Android 8.0+')}</li>
        <li><Smartphone size={16}/>{t('iOS 14+', 'iOS 14+')}</li>
        <li><ShieldCheck size={16}/>{t('أمان وتشفير كامل للبيانات', 'Your data, encrypted')}</li>
      </ul>
    </>
  );
}

// The three checks his board prints inside each app card, in the same order it prints them.
export function DownloadChecks({en, app}: {en: boolean; app: 'windows' | 'manager' | 'members'}) {
  const t = (ar: string, english: string) => (en ? english : ar);
  const checks = {
    windows: [
      t('تشغيل بدون انقطاع وسرعة قصوى', 'Runs without interruption, at full speed'),
      t('ربط مباشر ببوابات الدخول والبصمة', 'Connects to entry gates and fingerprint'),
      t('طباعة فواتير وإيصالات فورية', 'Prints invoices and receipts instantly'),
      t('تحديثات تلقائية مستمرة', 'Automatic updates'),
    ],
    manager: [
      t('متابعة الحضور والمشتركين لحظة بلحظة', 'Attendance and members, live'),
      t('لوحة تحكم كاملة للمدربين والموظفين', 'A full console for trainers and staff'),
      t('تنبيهات فورية وتلقي المدفوعات', 'Instant alerts and payment collection'),
      t('متوافق مع iOS و Android', 'Works on iOS and Android'),
    ],
    members: [
      t('حجز الحصص ومتابعة جدول التدريب', 'Book classes and follow your plan'),
      t('متابعة الاشتراك وتنبيهات التجديد', 'Membership status and renewal reminders'),
      t('كود QR شخصي للدخول السريع', 'A personal QR code for fast entry'),
      t('تواصل مباشر مع المدربين', 'Talk to your trainers'),
    ],
  } as const;
  return (
    <ul className={styles.checks}>
      {checks[app].map((line) => (
        <li key={line}><Check size={15} aria-hidden="true"/>{line}</li>
      ))}
    </ul>
  );
}
