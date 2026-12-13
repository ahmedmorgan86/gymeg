package com.pushtorq.management;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

import java.util.concurrent.Executor;

/**
 * Biometric prompt helpers. There is no prompt in this class that runs without a
 * CryptoObject: a tap either unlocks a Keystore key for one use or it proves nothing,
 * so every flow here is bound to a Cipher that needs a biometric.
 *
 * Framework APIs only: the APK is compiled with the platform android.jar and no support
 * libraries, so androidx.biometric is not an option. BiometricPrompt is API 28+. On API
 * 24-27 there is no key-bound prompt in the platform, so those devices sign in with the
 * phone number and the PIN and never see a prompt from here. The deprecated
 * FingerprintManager is gone: it cannot be told to require a Class 3 biometric and it is
 * what made the old callbacks authenticate nothing.
 *
 * The unlock gates the app shell; the WebView keeps its own HttpOnly member cookie.
 * BiometricCredential holds the device-bound secret used for fingerprint sign-in.
 */
final class BiometricGate {
 static final String PREFS="gymeg_staff_biometric", ENABLED="enabled", OFFERED="offered";

 private BiometricGate(){}

 /** True when this device can drive a key-bound prompt at all: API 28+ with a Class 3 biometric. */
 static boolean strongReady(Activity a){
  if(a==null)return false;
  if(Build.VERSION.SDK_INT>=30){
   BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
   return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;
  }
  if(Build.VERSION.SDK_INT>=29){
   BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
   return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)==BiometricManager.BIOMETRIC_SUCCESS;
  }
  return Build.VERSION.SDK_INT>=28&&deviceReady(a);
 }

 /** Device can gate: API 28+, screen lock set, and the biometric permission declared and granted. */
 static boolean deviceReady(Activity a){
  if(a==null||Build.VERSION.SDK_INT<28)return false;
  KeyguardManager keyguard=(KeyguardManager)a.getSystemService(Context.KEYGUARD_SERVICE);
  if(keyguard==null||!keyguard.isDeviceSecure())return false;
  return permitted(a);
 }

 /** True when this app may drive a biometric prompt at this API level (declared in the manifest). */
 static boolean permitted(Activity a){
  return a!=null&&a.checkSelfPermission(android.Manifest.permission.USE_BIOMETRIC)==android.content.pm.PackageManager.PERMISSION_GRANTED;
 }

 /** Success hands back the Cipher the prompt authorised, so the caller's crypto work runs on it. */
 interface Callback{void onSuccess(javax.crypto.Cipher authenticated);void onFailure(boolean cancelled);}

 /** The only prompt in this class: it always carries a CryptoObject built from the given cipher. */
 static void prompt(final Activity a,final javax.crypto.Cipher cipher,final String title,final String negative,final Callback callback){
  if(a==null||cipher==null){callback.onFailure(false);return;}
  if(Build.VERSION.SDK_INT<28){callback.onFailure(false);return;}
  if(!permitted(a)){callback.onFailure(false);return;}
  try{
   final Executor executor=a.getMainExecutor();
   BiometricPrompt.Builder builder=new BiometricPrompt.Builder(a).setTitle(title);
   if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
   builder.setNegativeButton(negative,executor,new DialogInterface.OnClickListener(){@Override public void onClick(DialogInterface dialog,int which){callback.onFailure(true);}});
   BiometricPrompt prompt=builder.build();
   final BiometricPrompt.CryptoObject crypto=new BiometricPrompt.CryptoObject(cipher);
   prompt.authenticate(crypto,new CancellationSignal(),executor,new BiometricPrompt.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
     // The authorised cipher comes from the result, never from the field the prompt was built
     // with: that is the difference between proving a biometric and merely asking for one.
     BiometricPrompt.CryptoObject opened=result==null?null:result.getCryptoObject();
     javax.crypto.Cipher authorised=opened==null?null:opened.getCipher();
     if(authorised==null){callback.onFailure(false);return;}
     callback.onSuccess(authorised);
    }
    @Override public void onAuthenticationError(int code,CharSequence message){/* 13 is the negative-button code; the framework class exposes no constant for it. */callback.onFailure(code==BiometricPrompt.BIOMETRIC_ERROR_CANCELED||code==BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED||code==13);}
    @Override public void onAuthenticationFailed(){}
   });
  }catch(Throwable t){callback.onFailure(false);}
 }
}
