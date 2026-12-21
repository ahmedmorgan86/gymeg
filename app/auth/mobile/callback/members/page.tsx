import {headers} from 'next/headers';
import CallbackNotice, {callbackLang} from '../callback-notice';
import OpenInApp from '../management/open-in-app';

export const dynamic = 'force-dynamic';

// Members-app landing page for the Android OAuth handoff link when Android has
// not (yet) verified the App Link and the URL opens in the browser instead of
// the app. The handoff code in the query string is single-use and bound to the
// app's verifier, so it is useless to anyone but that app instance; this page
// never reads or displays it.
export default async function MembersMobileCallbackPage() {
  const lang = callbackLang((await headers()).get('x-gymeg-lang'));
  return (
    <CallbackNotice
      lang={lang}
      title={{ar: 'تسجيل الدخول يكتمل في التطبيق', en: 'Sign-in finishes in the app'}}
      body={{ar: 'ارجع إلى تطبيق GymEG الأعضاء لإكمال تسجيل الدخول.', en: 'Return to the GymEG Members app to finish signing in.'}}
    >
      <OpenInApp
        lang={lang}
        appPackage="com.pushtorq.members"
        appName={{ar: 'تطبيق GymEG الأعضاء', en: 'GymEG Members'}}
        callbackPath="/auth/mobile/callback/members"
      />
    </CallbackNotice>
  );
}
