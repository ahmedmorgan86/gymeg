import {headers} from 'next/headers';
import CallbackNotice, {callbackLang} from '../callback-notice';
import OpenInApp from '../management/open-in-app';

export const dynamic = 'force-dynamic';

// Support-app landing page for the Android OAuth handoff link when Android has
// not (yet) verified the App Link and the URL opens in the browser instead of
// the app. The handoff code in the query string is single-use and bound to the
// app's verifier, so it is useless to anyone but that app instance; this page
// never reads or displays it.
export default async function SupportMobileCallbackPage() {
  const lang = callbackLang((await headers()).get('x-gymeg-lang'));
  return (
    <CallbackNotice
      lang={lang}
      title={{ar: 'تسجيل الدخول يكتمل في التطبيق', en: 'Sign-in finishes in the app'}}
      body={{ar: 'ارجع إلى تطبيق GymEG الدعم لإكمال تسجيل الدخول.', en: 'Return to the GymEG Support app to finish signing in.'}}
    >
      <OpenInApp
        lang={lang}
        appPackage="com.gymos.support"
        appName={{ar: 'تطبيق GymEG الدعم', en: 'GymEG Support'}}
        callbackPath="/auth/mobile/callback/support"
      />
    </CallbackNotice>
  );
}
