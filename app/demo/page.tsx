import type {Metadata} from 'next';
import Link from 'next/link';
import {demoMetadata} from '../lib/seo';
import {PublicChrome} from '../public-chrome';
import PublicMeasurement from '../public-measurement';
import ContactBand from '../contact-band';

export async function generateMetadata({searchParams}: {searchParams: Promise<{lang?: string | string[]}>}): Promise<Metadata> {
  const {lang} = await searchParams;
  const requested = Array.isArray(lang) ? lang[0] : lang;
  return demoMetadata(requested === 'en');
}

export default async function Trial({searchParams}: {searchParams: Promise<{lang?: string | string[]}>}) {
  const params = await searchParams;
  const requested = Array.isArray(params.lang) ? params.lang[0] : params.lang;
  const en = requested === 'en';
  const t = (ar: string, enText: string) => (en ? enText : ar);
  return (
    <PublicChrome en={en} otherHref={en ? '/demo' : '/demo?lang=en'} current={en ? '/demo?lang=en' : '/demo'}>
      <PublicMeasurement />
      <main className="auth-shell">
        {/* The primary action sits above the card so it is on the first screen at 390: the
            card's own button is below several paragraphs of explanation. */}
        <div className="auth-cta-top">
          <Link prefetch={false} className="button primary" href={en ? '/sign-in?register=1&lang=en' : '/sign-in?register=1'} style={{whiteSpace: 'normal', textAlign: 'center'}}>
            {t('إنشاء حساب وبدء التجربة', 'Create an account and start the trial')}
          </Link>
        </div>
        <ContactBand ar="صفحة التواصل" en="Contact page" english={en} question={t('مش جاهز تعمل حساب؟', 'Not ready to create an account?')} />
        <section className="auth-card">
          <h1>{t('جرّب GymEG لمدة 14 يومًا مجانًا', 'Try GymEG free for 14 days')}</h1>
          <p>{t('نفس التطبيق الكامل، بنادٍ مستقل وبيانات خاصة بك. لا تحتاج دعوة من فريق أو كود دعوة.', 'The full application, with an independent club and your own data. No team invitation or invite code is required.')}</p>
          <ol>
            <li>{t('أنشئ حساب المالك أو سجّل الدخول.', 'Create an owner account or sign in.')}</li>
            <li>{t('بعد تأكيد بريدك: لو أنت اللي بتنشئ النادي، أدخل اسمه وفعّل خيار «ابدأ تجربة 14 يومًا لهذا النادي الآن». ولو وصلك كود دعوة من الفريق، اقبله بدل إنشاء نادي.', 'After confirming your email: if you are creating the club, enter its name and tick “Start this club’s 14-day trial now”. If the team sent you an invite code, accept it instead of creating a club.')}</li>
            <li>{t('التجربة تبدأ من التفعيل، لا من إنشاء النادي. لو مافعلتش الخيار، أو انضميت لنادي موجود، كارت النادي في «أنديتي» بيعرض زر «ابدأ تجربتك المجانية — 14 يومًا»؛ اضغطه وبعدها افتح النادي.', 'The trial starts at activation, not at club creation. If you left the option off, or you joined an existing club, the club’s card in “My clubs” carries a “Start your free 14-day trial” button; select it, then open your club.')}</li>
          </ol>
          <p>{t('التجربة مرة واحدة للمالك. بعد انتهائها يتوقف التشغيل وفق الترخيص. للاستمرار اختر Basic أو Standard أو Pro بالأسعار المعلنة في صفحة الباقات، والدفع بالتحويل بدون تحصيل تلقائي.', 'The trial is available once per owner. After it ends, operation stops according to the license. To continue, choose Basic, Standard or Pro at the prices on the Pricing page. You pay by transfer, with no automatic charge.')}</p>
          {/* One trial button on this page, not two: the card carried a second copy of the same
              "Create an account and start the trial" button the strip above it already shows, and
              both were on one 1112 screen (measured 24 December, y=124 and y=819). The strip keeps
              the button - it is the one above the fold - and the card ends on the way back. */}
          <div style={{display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginTop: '20px'}}>
            <Link prefetch={false} href={en ? '/en' : '/'} style={{padding: '10px 4px'}}>{t('العودة للرئيسية', 'Back to home')}</Link>
          </div>
        </section>
      </main>
    </PublicChrome>
  );
}
