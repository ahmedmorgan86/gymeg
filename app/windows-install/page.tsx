import type {Metadata} from 'next';
import Link from 'next/link';
import PublicHeader from '../public-header';
import '../member-install/install.css';
import {indexingAllowed, siteOrigin} from '../lib/seo';
import {windowsPendingLine, windowsReleaseInfo, windowsReleaseState} from '../lib/windows-release';

// The install page is real help content: it answers the first-run SmartScreen warning every
// Windows user meets, with the steps and the labels on the dialog. It is one page in two
// languages, so each language gets its own canonical address and the pair a hreflang link
// instead of being read as a duplicate of each other.
export async function generateMetadata({searchParams}:{searchParams:Promise<{lang?:string}>}):Promise<Metadata>{
  const {lang}=await searchParams,en=lang==='en',origin=siteOrigin();
  const arPath='/windows-install',enPath=arPath+'?lang=en';
  const title=en?'Installing GymEG on Windows | Clearing the SmartScreen warning':'تثبيت GymEG على Windows | تجاوز تحذير SmartScreen';
  const description=en?'Step by step: install the GymEG Windows app, get past "Windows protected your PC" without turning off any protection, and sign in with your existing club account.':'خطوات تثبيت تطبيق GymEG على Windows وتجاوز رسالة "Windows protected your PC" دون تعطيل أي حماية، ثم الدخول بحساب النادي الحالي.';
  return {metadataBase:new URL(origin),title,description,robots:{index:indexingAllowed(),follow:true},alternates:{canonical:origin+(en?enPath:arPath),languages:{ar:origin+arPath,en:origin+enPath,'x-default':origin+arPath}},openGraph:{type:'article',siteName:'GymEG',title,description,url:origin+(en?enPath:arPath),locale:en?'en_US':'ar_EG'},twitter:{card:'summary_large_image',title,description}};
}

const steps = {
  ar: [
    'حمّل ملف التثبيت من زر «تحميل نسخة Windows» أعلى الصفحة، واتركه حتى ينتهي التنزيل.',
    'افتح الملف من مجلد التنزيلات. اسم الملف يبدأ بـ GymEG.',
    'إذا ظهرت رسالة "Windows protected your PC" اضغط More info ثم Run anyway.',
    'أكمل التثبيت، افتح التطبيق، وسجّل بنفس حسابك الحالي.',
  ],
  en: [
    'Download the installer with the “Download for Windows” button at the top of the page and let it finish.',
    'Open the file from your Downloads folder. The file name starts with GymEG.',
    'If "Windows protected your PC" appears, choose More info, then Run anyway.',
    'Finish setup, open the app, and sign in with your existing account.',
  ],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  // The version, size and date come from the published release record, never from a number typed
  // here: a page that names a build the download does not hand out is the failure this prevents.
  const state = windowsReleaseState();
  const info = await windowsReleaseInfo();
  const release = info ? {
    version: info.version,
    megabytes: Math.round(info.size / 1048576),
    dateAr: new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(new Date(info.publishedAt)),
    dateEn: new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).format(new Date(info.publishedAt)),
  } : null;
  const { lang } = await searchParams;
  const en = lang === 'en';
  const t = (ar: string, english: string) => (en ? english : ar);
  const list = en ? steps.en : steps.ar;
  return (
    <main className="mobile-install-guide" dir={en ? 'ltr' : 'rtl'}>
      {/* The language chip is the header's own, and it needs this page's other-language address:
          the page used to pass a second language link of its own as well, so the bar printed
          "English English" (measured on the live build, 24 December, at 1112 and 390). */}
      <PublicHeader
        en={en}
        variant="document"
        documentLinks={[{href: '/', label: t('الرئيسية', 'Home')}]}
        langHref={'/windows-install' + (en ? '' : '?lang=en')}
      />
      <section className="install-intro">
        <small>WINDOWS</small>
        <h1>{t('تثبيت GymEG على Windows', 'Installing GymEG on Windows')}</h1>
        <p>
          {t(
            'Windows قد يعرض تحذيرًا في أول تثبيت لأن الملف جديد ولم ينتشر بعد. الخطوات التالية تتجاوز التحذير في ثوانٍ، ولا تحتاج تعطيل أي حماية.',
            'Windows can warn on the first install because the file is new and not yet widely downloaded. The steps below clear the warning in seconds, and you do not need to turn off any protection.'
          )}
        </p>
        <a className="button primary" href="/downloads/windows" download>{t('تحميل نسخة Windows', 'Download for Windows')}</a>
        {release&&<small className="install-release">
          {t(`الإصدار ${release.version} · ${release.megabytes} ميجا · آخر تحديث ${release.dateAr}`,
             `Version ${release.version} · ${release.megabytes} MB · last updated ${release.dateEn}`)}
        </small>}
        {/* The one state with no number to print: the repository already names a newer build than
            the one published. It says so; it never drops the line and leaves the page silent. */}
        {!release&&state.kind==='pending'&&<small className="install-release">{windowsPendingLine(state.version,!en)}</small>}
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
