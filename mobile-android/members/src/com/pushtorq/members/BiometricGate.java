package com.pushtorq.members;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.security.KeyStore;
import java.util.concurrent.Executor;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Opt-in device unlock for the member app, bound to the member session.
 *
 * Framework APIs only: the APK is compiled with the platform android.jar and no
 * support libraries (mobile-android/build.py), so androidx.biometric is not an option.
 *
 * Three rungs, tried in order, and every one of them ends somewhere that works:
 *   1. a Class 3 biometric unlocking a Keystore key through a CryptoObject,
 *   2. any biometric as a presence check that only opens the shell (no key),
 *   3. phone and PIN, which always exists.
 *
 * Two rules keep this from breaking a device:
 *   - No method signature, field type or static initialiser may name a type newer
 *     than minSdk. A signature is resolved when the class is verified, before any
 *     try/catch can run, which is how a build once failed to open at all.
 *   - A prompt that carries a CryptoObject may only allow BIOMETRIC_STRONG. The
 *     framework throws IllegalArgumentException for any other strength, so naming
 *     BIOMETRIC_WEAK there made every Android 11+ device fall back to the PIN.
 */
final class BiometricGate {
 static final String PREFS="gymeg_biometric", ENABLED="enabled", OFFERED="offered";
 private static final String GATE_ALIAS="gymeg_gate", FAILURE_FILE="biometric-last-failure.txt";

 private BiometricGate(){}

 interface Callback{void onSuccess();void onFailure(boolean cancelled);}

 /** True when the device has a Class 3 biometric, the only kind that can unlock a CryptoObject key. */
 static boolean strongReady(Activity a){
  if(a==null||Build.VERSION.SDK_INT<29)return false;
  BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
  if(manager==null)return false;
  if(Build.VERSION.SDK_INT>=30)return manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;
  // API 29 has no strength argument and no Authenticators class; the no-argument call is the
  // only one that exists there, and reading Authenticators on 29 would throw NoSuchFieldError.
  return manager.canAuthenticate()==BiometricManager.BIOMETRIC_SUCCESS;
 }

 /** Device can gate at all: a screen lock plus some enrolled biometric. */
 static boolean deviceReady(Activity a){
  if(a==null)return false;
  KeyguardManager keyguard=(KeyguardManager)a.getSystemService(Context.KEYGUARD_SERVICE);
  if(keyguard==null||!keyguard.isDeviceSecure())return false;
  if(Build.VERSION.SDK_INT>=30){
   BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
   return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)==BiometricManager.BIOMETRIC_SUCCESS;
  }
  if(Build.VERSION.SDK_INT==29){
   BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
   return manager!=null&&manager.canAuthenticate()==BiometricManager.BIOMETRIC_SUCCESS;
  }
  // API 28 has BiometricPrompt but no BiometricManager. The prompt itself reports an
  // unsupported device through onAuthenticationError, which lands on the PIN fallback.
  return permitted(a);
 }

 /** True when this app may drive a biometric prompt at all. */
 static boolean permitted(Activity a){
  return a!=null&&Build.VERSION.SDK_INT>=28&&a.checkSelfPermission(android.Manifest.permission.USE_BIOMETRIC)==android.content.pm.PackageManager.PERMISSION_GRANTED;
 }

 /** The one-line reason the last attempt failed, for the failure screen. Empty when nothing failed. */
 static String lastFailureDetail(Activity a){
  if(a==null)return "";
  try{
   File file=new File(a.getFilesDir(),FAILURE_FILE);
   if(!file.exists())return "";
   FileInputStream in=new FileInputStream(file);
   ByteArrayOutputStream out=new ByteArrayOutputStream();
   byte[] buffer=new byte[512];
   int read;
   while((read=in.read(buffer))>0)out.write(buffer,0,read);
   in.close();
   String text=out.toString("UTF-8").trim();
   int cut=text.lastIndexOf('\n');
   if(cut>=0)text=text.substring(cut+1);
   return text.length()>240?text.substring(0,240):text;
  }catch(Throwable ignored){return "";}
 }

 private static void record(Activity a,String label,Throwable failure){
  String detail=label+": "+(failure==null?"unknown":failure.getClass().getSimpleName()+(failure.getMessage()==null?"":" ("+failure.getMessage()+")"));
  Log.e("GymEGBiometric",detail,failure);
  if(a==null)return;
  try{FileOutputStream out=new FileOutputStream(new File(a.getFilesDir(),FAILURE_FILE),false);out.write((System.currentTimeMillis()+" "+detail+"\n").getBytes("UTF-8"));out.flush();out.getFD().sync();out.close();}catch(Throwable ignored){}
 }

 /**
  * A cipher from the gate key, or a freshly generated one. A key that will not initialise is
  * deleted and replaced: an invalidated key (a new fingerprint enrolled, the lock screen
  * changed) otherwise stays in the Keystore for ever and the biometric never works again.
  */
 private static Cipher gateCipher(Activity a) throws Exception{
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");
  store.load(null);
  if(store.containsAlias(GATE_ALIAS)){
   try{
    Cipher existing=Cipher.getInstance("AES/GCM/NoPadding");
    existing.init(Cipher.ENCRYPT_MODE,(SecretKey)store.getKey(GATE_ALIAS,null));
    return existing;
   }catch(Throwable broken){
    record(a,"gate key reset",broken);
    try{store.deleteEntry(GATE_ALIAS);}catch(Throwable ignored){}
   }
  }
  KeyGenParameterSpec.Builder spec=new KeyGenParameterSpec.Builder(GATE_ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
   .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
   .setKeySize(256)
   .setUserAuthenticationRequired(true)
   // A gate over a screen, not a vault: a new fingerprint must not brick the key. The member
   // session itself stays in the WebView's HttpOnly cookie, which this key never protects.
   .setInvalidatedByBiometricEnrollment(false);
  if(Build.VERSION.SDK_INT>=30)spec.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);
  else spec.setUserAuthenticationValidityDurationSeconds(-1);
  KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
  generator.init(spec.build());
  generator.generateKey();
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.ENCRYPT_MODE,(SecretKey)store.getKey(GATE_ALIAS,null));
  return cipher;
 }

 /**
  * The prompt must hand back the same cipher it was given: a success without it is not proof
  * the key opened. The parameter is Object on purpose - a signature naming an API 28 class is
  * resolved at class verification, before any try/catch can run.
  */
 private static boolean unlocked(Object object,Cipher expected){
  if(object==null)return false;
  if(!(object instanceof BiometricPrompt.CryptoObject))return false;
  Cipher prompted=((BiometricPrompt.CryptoObject)object).getCipher();
  return prompted!=null&&prompted==expected;
 }

 /** Gate the shell: a strong biometric over the gate key, else a presence check, else the PIN. */
 static void prompt(final Activity a,final String title,final String negative,final Callback callback){
  if(a==null){callback.onFailure(true);return;}
  if(!permitted(a)){record(a,"not permitted",null);callback.onFailure(true);return;}
  if(strongReady(a)){
   try{
    prompt(a,gateCipher(a),title,negative,callback);
    return;
   }catch(Throwable failure){
    record(a,"gate cipher",failure);
   }
  }
  if(deviceReady(a)){promptPresence(a,title,negative,callback);return;}
  record(a,"no biometric available",null);
  callback.onFailure(false);
 }

 /** Prompt whose success unlocks the given cipher: the key behind it needs a biometric per use. */
 static void prompt(final Activity a,final Cipher cipher,final String title,final String negative,final Callback callback){
  if(a==null||cipher==null){callback.onFailure(false);return;}
  if(Build.VERSION.SDK_INT<28){callback.onFailure(false);return;}
  final Executor executor=a.getMainExecutor();
  BiometricPrompt.Builder builder=new BiometricPrompt.Builder(a).setTitle(title);
  // Only BIOMETRIC_STRONG may accompany a CryptoObject; any other explicit strength makes
  // authenticate() throw IllegalArgumentException. Left unset on 28-29, where the default for
  // crypto authentication is already strong.
  if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
  builder.setNegativeButton(negative,executor,new DialogInterface.OnClickListener(){@Override public void onClick(DialogInterface dialog,int which){callback.onFailure(true);}});
  try{
   BiometricPrompt prompt=builder.build();
   prompt.authenticate(new BiometricPrompt.CryptoObject(cipher),new CancellationSignal(),executor,new BiometricPrompt.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
     if(!unlocked(result.getCryptoObject(),cipher)){record(a,"prompt returned no cipher",null);callback.onFailure(false);return;}
     callback.onSuccess();
    }
    @Override public void onAuthenticationError(int code,CharSequence message){
     boolean cancelled=code==BiometricPrompt.BIOMETRIC_ERROR_CANCELED||code==BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED||code==13;
     if(!cancelled)record(a,"error "+code+(message==null?"":" "+message),null);
     callback.onFailure(cancelled);
    }
    @Override public void onAuthenticationFailed(){}
   });
  }catch(Throwable failure){
   record(a,"authenticate",failure);
   callback.onFailure(false);
  }
 }

 /**
  * Presence-only prompt for a Class 2 biometric: it opens the shell and nothing more, which is
  * the honest promise for a device whose sensor cannot unlock a key.
  */
 private static void promptPresence(final Activity a,final String title,final String negative,final Callback callback){
  final Executor executor=a.getMainExecutor();
  BiometricPrompt.Builder builder=new BiometricPrompt.Builder(a).setTitle(title);
  if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK);
  builder.setNegativeButton(negative,executor,new DialogInterface.OnClickListener(){@Override public void onClick(DialogInterface dialog,int which){callback.onFailure(true);}});
  try{
   BiometricPrompt prompt=builder.build();
   prompt.authenticate(new CancellationSignal(),executor,new BiometricPrompt.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){callback.onSuccess();}
    @Override public void onAuthenticationError(int code,CharSequence message){
     boolean cancelled=code==BiometricPrompt.BIOMETRIC_ERROR_CANCELED||code==BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED||code==13;
     if(!cancelled)record(a,"presence error "+code+(message==null?"":" "+message),null);
     callback.onFailure(cancelled);
    }
    @Override public void onAuthenticationFailed(){}
   });
  }catch(Throwable failure){
   record(a,"presence authenticate",failure);
   callback.onFailure(false);
  }
 }
}
