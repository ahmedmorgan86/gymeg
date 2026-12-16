import Link from 'next/link';
import '../member-install/install.css';
import '../app-shell.css';

export const metadata = {
  title: 'GymEG Windows — تثبيت التطبيق',
  description: 'خطوات تثبيت تطبيق GymEG على Windows وتجاوز تحذير SmartScreen في أول تشغيل.',
  robots: { index: false, follow: false },
};

const steps = {
  ar: [
    'حمّل ملف التثبيت من الزر أدناه، واتركه حتى ينتهي التنزيل.',
    'افتح الملف من مجلد التنزيلات. اسم الملف يبدأ بـ GymEG.',
    'إذا ظهرت رسالة "Windows protected your PC" اضغط More info ثم Run anyway.',
    'أكمل التثبيت، افتح التطبيق، وسجّل بنفس حسابك الحالي.',
  ],
  en: [
    'Download the installer with the button below and let it finish.',
    'Open the file from your Downloads folder. The file name starts with GymEG.',
    'If "Windows protected your PC" appears, choose More info, then Run anyway.',
    'Finish setup, open the app, and sign in with your existing account.',
  ],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const en = lang === 'en';
  const t = (ar: string, english: string) => (en ? english : ar);
  const list = en ? steps.en : steps.ar;
  return (
    <main className="mobile-install-guide" dir={en ? 'ltr' : 'rtl'}>
      <header>
        <Link href="/">GymEG</Link>
        <Link href={'/windows-install' + (en ? '' : '?lang=en')}>{en ? 'العربية' : 'English'}</Link>
      </header>
      <section className="install-intro">
        <small>WINDOWS</small>
        <h1>{t('تثبيت GymEG على Windows', 'Installing GymEG on Windows')}</h1>
        <p>
          {t(
            'التطبيق موقّع باسم GymEG، لكن Windows قد يعرض تحذيرًا في أول تثبيت لأن الملف جديد ولم ينتشر بعد. الخطوات التالية تتجاوز التحذير في ثوانٍ، ولا تحتاج تعطيل أي حماية.',
            'The app is signed by GymEG, but Windows can warn on the first install because the file is new and not yet widely downloaded. The steps below clear the warning in seconds, and you do not need to turn off any protection.'
          )}
        </p>
        <a className="button primary" href="/downloads/windows" download>{t('تحميل نسخة Windows', 'Download for Windows')}</a>
      </section>
      <div className="install-platforms">
        <section className="card">
          <h2>{t('الخطوات', 'The steps')}</h2>
          <ol>
            {list.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
        <section className="card">
          <h2>{t('شكل الرسالة', 'What the message looks like')}</h2>
          <div
            dir="ltr"
            style={{
              border: '1px solid rgba(0,0,0,0.14)',
              borderRadius: 10,
              overflow: 'hidden',
              background: '#f3f3f3',
              color: '#1b1b1b',
              fontSize: '0.85rem',
              lineHeight: 1.5,
            }}
          >
            <div style={{ background: '#ffffff', padding: '14px 16px' }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>Windows protected your PC</strong>
              <span style={{ display: 'block', color: '#444' }}>
                Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderTop: '1px solid rgba(0,0,0,0.1)' }}>
              <span style={{ border: '1px solid #0b6cbf', color: '#0b6cbf', borderRadius: 4, padding: '1px 6px', fontWeight: 700 }}>1</span>
              <span style={{ color: '#0b6cbf', textDecoration: 'underline' }}>More info</span>
              <span style={{ marginInlineStart: 'auto', border: '1px solid #8a8a8a', borderRadius: 4, padding: '4px 12px' }}>Don&apos;t run</span>
              <span style={{ border: '1px solid #8a8a8a', borderRadius: 4, padding: '4px 12px', position: 'relative' }}>
                <span style={{ border: '1px solid #0b6cbf', color: '#0b6cbf', borderRadius: 4, padding: '1px 6px', fontWeight: 700, marginInlineEnd: 6 }}>2</span>
                Run anyway
              </span>
            </div>
          </div>
          <p>
            {t(
              'اضغط More info أولًا، ثم يظهر زر Run anyway في أسفل الرسالة.',
              'Choose More info first; the Run anyway button then appears at the bottom of the message.'
            )}
          </p>
        </section>
      </div>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>{t('ملاحظات', 'Notes')}</h2>
        <ul>
          <li>{t('نزّل الملف من gymeg.com فقط. أي رابط آخر ليس منّا.', 'Download the file from gymeg.com only. Any other link is not ours.')}</li>
          <li>{t('لا تحتاج تعطيل SmartScreen أو صلاحيات المدير لتشغيل التطبيق.', 'You do not need to disable SmartScreen or run as administrator.')}</li>
          <li>{t('بعد التثبيت يعمل التطبيق بنفس حساب النادي وبياناته.', 'After setup the app uses your existing club account and records.')}</li>
        </ul>
        <Link className="button secondary" href={'/guides/windows'+(en?'?lang=en':'')}>{t('دليل Windows', 'Windows guide')}</Link>
      </section>
      <footer style={{ textAlign: 'center', marginTop: 24, display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap', fontSize: '0.9rem' }}>
        <Link href={(en?'/en/terms':'/terms')}>{t('شروط الخدمة', 'Terms of Service')}</Link>
        <Link href={(en?'/en/privacy':'/privacy')}>{t('سياسة الخصوصية', 'Privacy Policy')}</Link>
      </footer>
    </main>
  );
}
