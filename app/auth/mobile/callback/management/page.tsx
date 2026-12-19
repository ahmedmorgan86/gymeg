'use client';
import {useCallback,useEffect,useState} from 'react';

// Where Android lands when the App Link did not open the app: the browser finished the
// Google sign-in and the handoff code is in this page's query string.
//
// The page used to be a dead end that told the visitor to "return to the app" - a thing
// the page itself could not do. On 19 Dec 2026 that is exactly what happened to the
// owner: the served APK is signed with a certificate the asset links file did not list,
// so Android had never verified the link, and Chrome kept the URL. The fingerprint is
// fixed (public/.well-known/assetlinks.json), and this page now also asks Android to open
// the app by package, which works as soon as the app declares the VIEW filter even if
// verification has not landed on that phone yet. The handoff code stays in the query
// string, so the app receives the same URL it would have received from the link.
const APP_PACKAGE = 'com.pushtorq.management';
const CALLBACK_PATH = '/auth/mobile/callback/management';

export default function ManagementMobileCallbackPage() {
  const [tried, setTried] = useState(false);
  const openApp = useCallback(() => {
    const query = typeof window === 'undefined' ? '' : window.location.search;
    const target = `intent://gymeg.com${CALLBACK_PATH}${query}#Intent;scheme=https;package=${APP_PACKAGE};end`;
    setTried(true);
    try {
      window.location.replace(target);
    } catch {
      // A browser that does not understand intent:// leaves the page where it is.
    }
  }, []);
  // Once, on arrival: a second automatic attempt would fight the user if they came back.
  useEffect(() => {
    openApp();
  }, [openApp]);
  return (
    <main dir="rtl" lang="ar" style={{fontFamily: 'sans-serif', padding: '2rem', textAlign: 'center'}}>
      <h1>تسجيل الدخول يكتمل في التطبيق</h1>
      <p>لو تطبيق GymEG إدارة النادي مفتحش لوحده، اضغط الزرار تحت.</p>
      <p>
        <button type="button" onClick={openApp} style={{fontSize: '1rem', padding: '0.75rem 1.5rem', borderRadius: '0.75rem'}}>
          افتح تطبيق GymEG إدارة النادي
        </button>
      </p>
      <p>ولو التطبيق لسه مش بيفتح، ادخل من التطبيق بالإيميل وكلمة المرور — الدخول ده شغال دايمًا.</p>
      {tried && <p style={{opacity: 0.7}}>لو مفيش حاجة حصلت، التطبيق مش مسجّل على الرابط ده على الموبايل ده بعد. حدّث التطبيق من gymeg.com/downloads.</p>}
      <p dir="ltr" lang="en" style={{opacity: 0.75}}>
        Sign-in complete. Open the GymEG Management app to finish, or sign in there with your email and password.
      </p>
    </main>
  );
}
