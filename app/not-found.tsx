import Link from 'next/link';

export const metadata = {title: 'الصفحة غير موجودة — GymEG'};

export default function NotFound() {
  return (
    <main
      dir="rtl"
      lang="ar"
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#12101c',
        color: '#f4f1ff',
        fontFamily: 'Cairo, system-ui, sans-serif',
        padding: '24px',
      }}
    >
      <div style={{maxWidth: 520, textAlign: 'center', lineHeight: 1.9}}>
        <p style={{fontSize: 64, fontWeight: 900, margin: 0, color: '#A98FF5', letterSpacing: '0.02em'}}>404</p>
        <h1 style={{fontSize: 26, fontWeight: 900, margin: '8px 0 12px'}}>الصفحة غير موجودة</h1>
        <p style={{fontSize: 17, margin: '0 0 24px', color: '#cfc7e8'}}>
          الرابط الذي فتحته غير صحيح أو لم يعد موجودًا. تقدر ترجع للموقع الرئيسي أو تفتح ناديك من جديد.
        </p>
        <div style={{display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap'}}>
          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 48,
              padding: '0 22px',
              borderRadius: 14,
              background: '#8d73df',
              color: '#fff',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            العودة إلى الموقع
          </Link>
          <Link
            href="/clubs"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 48,
              padding: '0 22px',
              borderRadius: 14,
              border: '1px solid #443c66',
              color: '#f4f1ff',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            أنديتي
          </Link>
        </div>
        <p dir="ltr" style={{fontSize: 14, marginTop: 24, color: '#a79fc4'}}>
          This page could not be found.
        </p>
      </div>
    </main>
  );
}
