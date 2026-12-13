package com.pushtorq.management;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;

import java.util.concurrent.Executor;
import javax.crypto.Cipher;

/**
 * Biometric prompt helpers for the staff app. No unlock gate: staff sign in
 * from the sign-in screen, so this class only drives the prompt around a
 * Keystore cipher.
 *
 * Framework APIs only: the APK is compiled with the platform android.jar and no
 * support libraries (mobile-android/build.py), so androidx.biometric is not an
 * option. API 28+ uses BiometricPrompt; API 26-27 falls back to FingerprintManager.
 *
 * The unlock gates the app shell; the WebView keeps its own HttpOnly member cookie.
 * BiometricCredential holds the device-bound secret used for fingerprint sign-in.
 */
final class BiometricGate {
 static final String PREFS="gymeg_staff_biometric", ENABLED="enabled", OFFERED="offered";

 private BiometricGate(){}

 /** True when the device has a Class 3 biometric, the only kind that can unlock a CryptoObject key. */
 static boolean strongReady(Activity a){
  if(a==null)return false;
  if(Build.VERSION.SDK_INT>=30){
   BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
   return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;
  }
  return fingerprintReady(a);
 }

 /** Device can gate: screen lock set and an enrolled biometric. */
 static boolean deviceReady(Activity a){
  if(a==null)return false;
  KeyguardManager keyguard=(KeyguardManager)a.getSystemService(Context.KEYGUARD_SERVICE);
  if(keyguard==null||!keyguard.isDeviceSecure())return false;
  if(Build.VERSION.SDK_INT>=29){
   BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
   return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)==BiometricManager.BIOMETRIC_SUCCESS;
  }
  return fingerprintReady(a);
 }

 @SuppressWarnings("deprecation")
 private static boolean fingerprintReady(Activity a){
  try{
   FingerprintManager manager=(FingerprintManager)a.getSystemService(Context.FINGERPRINT_SERVICE);
   return manager!=null&&manager.isHardwareDetected()&&manager.hasEnrolledFingerprints();
  }catch(RuntimeException e){return false;}
 }

 /** True when this app may drive a biometric prompt at this API level (declared in the manifest). */
 static boolean permitted(Activity a){
  String permission=Build.VERSION.SDK_INT>=28?android.Manifest.permission.USE_BIOMETRIC:android.Manifest.permission.USE_FINGERPRINT;
  return a!=null&&a.checkSelfPermission(permission)==android.content.pm.PackageManager.PERMISSION_GRANTED;
 }

 interface Callback{void onSuccess();void onFailure(boolean cancelled);}

 /** The prompt must hand back the same cipher it was given: a success without it is not proof the key opened. */
 private static boolean unlocked(BiometricPrompt.CryptoObject object,Cipher expected){
  return object!=null&&object.getCipher()!=null&&object.getCipher()==expected;
 }

 /** Same proof on the API 26-27 path: the framework returns the CryptoObject it authenticated. */
 @SuppressWarnings("deprecation")
 private static boolean unlocked(FingerprintManager.CryptoObject object,Cipher expected){
  return object!=null&&object.getCipher()!=null&&object.getCipher()==expected;
 }

 /** Prompt whose success unlocks the given cipher: the key behind it needs a biometric per use. */
 static void prompt(final Activity a,final javax.crypto.Cipher cipher,final String title,final String negative,final Callback callback){
  if(a==null||cipher==null){callback.onFailure(false);return;} if(!permitted(a)){callback.onFailure(false);return;}
  if(Build.VERSION.SDK_INT>=28){
   try{
   final Executor executor=a.getMainExecutor();
   BiometricPrompt.Builder builder=new BiometricPrompt.Builder(a).setTitle(title);
   if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
   builder.setNegativeButton(negative,executor,new DialogInterface.OnClickListener(){@Override public void onClick(DialogInterface dialog,int which){callback.onFailure(true);}});
   BiometricPrompt prompt=builder.build();
   prompt.authenticate(new BiometricPrompt.CryptoObject(cipher),new CancellationSignal(),executor,new BiometricPrompt.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
     if(!unlocked(result.getCryptoObject(),cipher)){callback.onFailure(false);return;}
     callback.onSuccess();
    }
    @Override public void onAuthenticationError(int code,CharSequence message){/* 13 is the negative-button code; the framework class exposes no constant for it. */callback.onFailure(code==BiometricPrompt.BIOMETRIC_ERROR_CANCELED||code==BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED||code==13);}
    @Override public void onAuthenticationFailed(){}
   });
   }catch(Throwable t){callback.onFailure(false);}
   return;
  }
  fingerprintPrompt(a,cipher,title,negative,callback);
 }

 @SuppressWarnings("deprecation")
 private static void fingerprintPrompt(final Activity a,final javax.crypto.Cipher cipher,final String title,final String negative,final Callback callback){
  try{
   final FingerprintManager manager=(FingerprintManager)a.getSystemService(Context.FINGERPRINT_SERVICE);
   if(manager==null||!manager.isHardwareDetected()||!manager.hasEnrolledFingerprints()){callback.onFailure(false);return;}
   final CancellationSignal signal=new CancellationSignal();
   manager.authenticate(new FingerprintManager.CryptoObject(cipher),signal,0,new FingerprintManager.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(FingerprintManager.AuthenticationResult result){
     if(!unlocked(result.getCryptoObject(),cipher)){callback.onFailure(false);return;}
     callback.onSuccess();
    }
    @Override public void onAuthenticationError(int code,CharSequence message){callback.onFailure(code==FingerprintManager.FINGERPRINT_ERROR_CANCELED||code==FingerprintManager.FINGERPRINT_ERROR_USER_CANCELED);}
    @Override public void onAuthenticationFailed(){}
   },new Handler(Looper.getMainLooper()));
  }catch(RuntimeException e){callback.onFailure(false);}
 }

 static void prompt(final Activity a,final String title,final String negative,final Callback callback){
  if(a==null){callback.onFailure(true);return;} if(!permitted(a)){callback.onFailure(true);return;}
  if(Build.VERSION.SDK_INT>=28){
   try{
   final Executor executor=a.getMainExecutor();
   BiometricPrompt prompt=new BiometricPrompt.Builder(a)
    .setTitle(title)
    .setNegativeButton(negative,executor,new DialogInterface.OnClickListener(){@Override public void onClick(DialogInterface dialog,int which){callback.onFailure(true);}})
    .build();
   prompt.authenticate(new CancellationSignal(),executor,new BiometricPrompt.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){callback.onSuccess();}
    @Override public void onAuthenticationError(int code,CharSequence message){/* 13 is the negative-button code; the framework class exposes no constant for it. */callback.onFailure(code==BiometricPrompt.BIOMETRIC_ERROR_CANCELED||code==BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED||code==13);}
    @Override public void onAuthenticationFailed(){}
   });
   }catch(Throwable t){callback.onFailure(false);}
   return;
  }
  fingerprintPrompt(a,title,negative,callback);
 }

 @SuppressWarnings("deprecation")
 private static void fingerprintPrompt(final Activity a,final String title,final String negative,final Callback callback){
  try{
   final FingerprintManager manager=(FingerprintManager)a.getSystemService(Context.FINGERPRINT_SERVICE);
   if(manager==null||!manager.isHardwareDetected()||!manager.hasEnrolledFingerprints()){callback.onFailure(false);return;}
   final CancellationSignal signal=new CancellationSignal();
   manager.authenticate(null,signal,0,new FingerprintManager.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(FingerprintManager.AuthenticationResult result){callback.onSuccess();}
    @Override public void onAuthenticationError(int code,CharSequence message){callback.onFailure(code==FingerprintManager.FINGERPRINT_ERROR_CANCELED||code==FingerprintManager.FINGERPRINT_ERROR_USER_CANCELED);}
    @Override public void onAuthenticationFailed(){}
   },new Handler(Looper.getMainLooper()));
  }catch(RuntimeException e){callback.onFailure(false);}
 }
}
