package com.pushtorq.management;

import android.app.Activity;
import javax.crypto.Cipher;

/**
 * The three apps share one biometric gate: com.pushtorq.shared.BiometricGate. This file only keeps
 * the names this app already calls, so the rules (a strong biometric with the cipher, the capability
 * check before the prompt, and no exception ever escaping to the UI thread) are written once.
 */
final class BiometricGate {
 static final String PREFS=com.pushtorq.shared.BiometricGate.PREFS;
 static final String ENABLED=com.pushtorq.shared.BiometricGate.ENABLED;
 static final String OFFERED=com.pushtorq.shared.BiometricGate.OFFERED;

 interface Callback{void onSuccess(Cipher authenticated);void onFailure(boolean cancelled);}

 static boolean strongReady(Activity a){return com.pushtorq.shared.BiometricGate.strongReady(a);}
 static boolean deviceReady(Activity a){return com.pushtorq.shared.BiometricGate.deviceReady(a);}
 static boolean permitted(Activity a){return com.pushtorq.shared.BiometricGate.permitted(a);}

 static void prompt(final Activity a,final Cipher cipher,final String title,final String negative,final Callback callback){
  com.pushtorq.shared.BiometricGate.prompt(a,cipher,title,negative,new com.pushtorq.shared.BiometricGate.Callback(){
   @Override public void onSuccess(){callback.onSuccess(cipher);}
   @Override public void onFailure(boolean cancelled){callback.onFailure(cancelled);}
  });
 }
}
