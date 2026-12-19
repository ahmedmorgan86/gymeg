import OpenInApp from './open-in-app';

export const dynamic = 'force-dynamic';

// Management-app landing page for the Android OAuth handoff link when Android has not
// (yet) verified the App Link and the URL opens in the browser instead of the app. The
// handoff code in the query string is single-use and bound to the app's verifier, so it
// is useless to anyone but that app instance; this page never reads or displays it - the
// client child only hands the same URL to Android.
//
// This used to be a dead end that told the visitor to "return to the app" - something the
// page itself could not do. On 19 Dec 2026 that is exactly what happened to the owner: the
// served APK is signed with a certificate the asset links file did not list, so Android had
// never verified the link and Chrome kept the URL. The fingerprint is fixed
// (public/.well-known/assetlinks.json); the child below also asks Android to open the app by
// package, which works as soon as the app declares the VIEW filter, even before that phone
// has re-verified the link.
export default function ManagementMobileCallbackPage() {
  return (
    <main dir="rtl" lang="ar" style={{ fontFamily: 'sans-serif', padding: '2rem', textAlign: 'center' }}>
      <h1>تسجيل الدخول يكتمل في التطبيق</h1>
      <p>ارجع إلى تطبيق GymEG إدارة النادي لإكمال تسجيل الدخول.</p>
      <OpenInApp />
      <p>ولو التطبيق مش بيفتح، ادخل من التطبيق بالإيميل وكلمة المرور — الدخول ده شغال دايمًا.</p>
      <p dir="ltr" lang="en">Sign-in complete. Please return to the GymEG Management app to finish signing in, or sign in there with your email and password.</p>
    </main>
  );
}
