import type {CSSProperties} from 'react';
import type {Metadata} from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'تأكيد البريد — GymEG',
  description: 'أكّد بريدك الإلكتروني لتفعيل حسابك في GymEG.',
  robots: {index: false, follow: false},
};

// The page the confirmation email points at.
//
// Why this page exists: GoTrue's own /verify link confirms the address on the
// first GET that reaches it, whoever sent it. A mail security scanner, a link
// preview or a second open burns the token, and the person's own click then
// lands on "Email link is invalid or has expired" (24 December 2026: measured
// on the live site, a HEAD request alone was enough). The email therefore
// points here, where a GET does nothing, and only the button posts the token to
// /auth/confirm/verify.
//
// It also removes the same-browser requirement the PKCE redirect flow carried:
// the server-side POST verifies with the token hash, so the link works from any
// browser, which is what a staff member who signs up on a phone and opens the
// mail on the club laptop needs.

type Search = Promise<Record<string, string | string[] | undefined>>;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] ?? '' : value ?? '');

export default async function ConfirmEmail({searchParams}: {searchParams: Search}) {
  const query = await searchParams;
  const tokenHash = one(query.token_hash).trim();
  const type = one(query.type).trim() || 'signup';
  const lang = one(query.lang);
  const en = lang === 'en';
  const t = (ar: string, text: string) => (en ? text : ar);
  const failed = one(query.error) === '1' || !tokenHash;

  const wrap: CSSProperties = {
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: '#12101C', color: '#F5F3FF', padding: '24px 12px',
    fontFamily: "Cairo, 'Segoe UI', Tahoma, Arial, sans-serif",
  };
  const card: CSSProperties = {
    width: '100%', maxWidth: '440px', background: '#1B1830', borderRadius: '20px',
    padding: '32px 24px', boxShadow: '0 20px 60px rgba(0,0,0,.35)', textAlign: 'center',
  };
  const button: CSSProperties = {
    width: '100%', marginTop: '20px', padding: '14px 18px', border: 0, borderRadius: '12px',
    background: '#A855F7', color: '#fff', fontSize: '16px', fontWeight: 700, cursor: 'pointer',
    fontFamily: 'inherit',
  };
  const link: CSSProperties = {color: '#C4B5FD', textDecoration: 'underline'};

  return (
    <main style={wrap} dir={en ? 'ltr' : 'rtl'}>
      <section style={card} data-confirm-email>
        <div style={{fontSize: 'var(--text-24)', fontWeight: 800, letterSpacing: '.5px'}}>GymEG</div>
        <h1 style={{fontSize: '20px', margin: '18px 0 8px'}}>
          {failed ? t('الرابط مش صالح', 'This link is not valid') : t('أكّد بريدك الإلكتروني', 'Confirm your email')}
        </h1>
        {failed ? (
          <>
            <p style={{color: '#C9C4E0', lineHeight: 1.7, margin: 0}}>
              {t(
                'الرابط ده اتفتح قبل كده أو انتهت صلاحيته. اطلب رابط جديد وافتح أحدث رسالة وصلتك.',
                'This link was already used or has expired. Request a new one and open the newest email you receive.',
              )}
            </p>
            <p style={{marginTop: '18px'}}>
              <a style={link} href={'/sign-in?error=confirmation' + (en ? '&lang=en' : '')}>
                {t('اطلب رابط تأكيد جديد', 'Request a new confirmation link')}
              </a>
            </p>
          </>
        ) : (
          <>
            <p style={{color: '#C9C4E0', lineHeight: 1.7, margin: 0}}>
              {t(
                'دوسة واحدة على الزرار ده بتأكّد بريدك وتفتح حسابك. مفيش حاجة بتحصل قبل ما تدوس.',
                'One click on the button below confirms your email and opens your account. Nothing happens before you press it.',
              )}
            </p>
            <form method="post" action="/auth/confirm/verify">
              <input type="hidden" name="token_hash" value={tokenHash} />
              <input type="hidden" name="type" value={type} />
              {en && <input type="hidden" name="lang" value="en" />}
              <button type="submit" style={button}>
                {t('تأكيد بريدي', 'Confirm my email')}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
