package com.pushtorq.shared;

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

import java.security.KeyStore;
import java.util.concurrent.Executor;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Opt-in device unlock, shared by the members, management and support apps so the biometric
 * rules live in one file instead of three copies that drift apart.
 *
 * Framework APIs only: the APK is compiled with the platform android.jar and no
 * support libraries (mobile-android/build.py), so androidx.biometric is not an
 * option. BiometricPrompt with a CryptoObject is the only path; on API 26-27 the
 * deprecated FingerprintManager is gone, so the caller falls back to phone and PIN.
 *
 * The unlock gates the app shell; the WebView keeps its own HttpOnly member cookie.
 * BiometricCredential adds the device-bound secret used for fingerprint sign-in.
 */
public final class BiometricGate {
 public static final String PREFS="gymeg_biometric", ENABLED="enabled", OFFERED="offered";

 private BiometricGate(){}

 /**
  * True when the device has a Class 3 biometric, the only kind that can unlock a CryptoObject key.
  * Below API 30 the framework has no way to ask for that class, and the deprecated
  * FingerprintManager is gone from this app, so the answer is no and the caller uses phone + PIN.
  */
 public static boolean strongReady(Activity a){
  if(a==null||Build.VERSION.SDK_INT<30)return false;
  BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
  return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;
 }

 /** Device can gate: screen lock set and an enrolled biometric. */
 public static boolean deviceReady(Activity a){
  if(a==null)return false;
  KeyguardManager keyguard=(KeyguardManager)a.getSystemService(Context.KEYGUARD_SERVICE);
  if(keyguard==null||!keyguard.isDeviceSecure())return false;
  if(Build.VERSION.SDK_INT>=29){
   BiometricManager manager=(BiometricManager)a.getSystemService(Context.BIOMETRIC_SERVICE);
   return manager!=null&&manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)==BiometricManager.BIOMETRIC_SUCCESS;
  }
  // API 28 has BiometricPrompt but no BiometricManager#canAuthenticate, and this app no longer
  // carries the deprecated fingerprint API, so 26-27 answers no here and the shell uses the PIN.
  return false;
 }

 public interface Callback{void onSuccess();void onFailure(boolean cancelled);}

 /**
  * True when this app may drive a biometric prompt. The member manifest declares USE_BIOMETRIC and
  * not the older USE_FINGERPRINT, so on API 26-27 there is no permission to authenticate under and
  * the app falls back to the phone-and-PIN button instead of asking for a finger it cannot read.
  */
 public static boolean permitted(Activity a){
  return Build.VERSION.SDK_INT>=28&&a!=null&&a.checkSelfPermission(android.Manifest.permission.USE_BIOMETRIC)==android.content.pm.PackageManager.PERMISSION_GRANTED;
 }

 private static final String GATE_ALIAS="gymeg_gate";

 /**
  * A cipher from the shell's gate key. The presence-only prompt used to authenticate with no
  * CryptoObject at all, which proves a finger touched the sensor and nothing about a key. The
  * gate now prompts around this cipher, so a success means the framework handed back a cipher
  * whose Keystore key opened under that authentication. A device with only a weak biometric
  * cannot open a Class 3 key, so it falls back to the password button, which is the intended
  * behaviour rather than a fingerprint that unlocks nothing.
  */
 private static Cipher gateCipher() throws Exception{
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");
  store.load(null);
  if(!store.containsAlias(GATE_ALIAS)){
   KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
   KeyGenParameterSpec.Builder spec=new KeyGenParameterSpec.Builder(GATE_ALIAS,KeyProperties.PURPOSE_ENCRYPT)
    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
    .setKeySize(256)
    .setUserAuthenticationRequired(true)
    .setInvalidatedByBiometricEnrollment(true);
   if(Build.VERSION.SDK_INT>=30)spec.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);
   generator.init(spec.build());
   generator.generateKey();
  }
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.ENCRYPT_MODE,(SecretKey)store.getKey(GATE_ALIAS,null));
  return cipher;
 }

 /**
  * The prompt must hand back the same cipher it was given: a success without it is not proof
  * the key opened. The parameter is Object on purpose: a method signature that names an API 28
  * class is resolved when the class is verified, which is exactly how a class-load failure
  * takes the whole app down before any try/catch can run. The cast happens inside the branch
  * that has already checked the API level.
  */
 private static boolean unlocked(Object object,Cipher expected){
  if(object==null)return false;
  if(!(object instanceof BiometricPrompt.CryptoObject))return false;
  Cipher prompted=((BiometricPrompt.CryptoObject)object).getCipher();
  return prompted!=null&&prompted==expected;
 }


 /** Prompt whose success unlocks the given cipher: the key behind it needs a biometric per use. */
 /** Prompt that gates the shell: it runs around a cipher from the gate key, so a success means a key
  * opened under that authentication rather than a finger touching the sensor. */
 public static void prompt(final Activity a,final String title,final String negative,final Callback callback){
  if(a==null){callback.onFailure(true);return;}
  if(!permitted(a)){callback.onFailure(true);return;}
  if(Build.VERSION.SDK_INT>=30&&!strongReady(a)){callback.onFailure(false);return;}
  final Cipher cipher;
  try{cipher=gateCipher();}catch(Throwable t){callback.onFailure(false);return;}
  prompt(a,cipher,title,negative,callback);
 }

 public static void prompt(final Activity a,final javax.crypto.Cipher cipher,final String title,final String negative,final Callback callback){
  if(a==null||cipher==null){callback.onFailure(false);return;}
  // A cipher-backed prompt only works with a Class 3 biometric. From API 30 the framework rejects
  // anything weaker outright, so ask first and let the caller take the password path instead of
  // handing BiometricPrompt a combination it will refuse.
  if(Build.VERSION.SDK_INT>=30&&!strongReady(a)){callback.onFailure(false);return;}
  if(Build.VERSION.SDK_INT>=28){
   final Executor executor=a.getMainExecutor();
   BiometricPrompt.Builder builder=new BiometricPrompt.Builder(a).setTitle(title);
   if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
   builder.setNegativeButton(negative,executor,new DialogInterface.OnClickListener(){@Override public void onClick(DialogInterface dialog,int which){callback.onFailure(true);}});
   BiometricPrompt prompt=builder.build();
   try{
   prompt.authenticate(new BiometricPrompt.CryptoObject(cipher),new CancellationSignal(),executor,new BiometricPrompt.AuthenticationCallback(){
    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
     if(!unlocked(result.getCryptoObject(),cipher)){callback.onFailure(false);return;}
     callback.onSuccess();
    }
    @Override public void onAuthenticationError(int code,CharSequence message){/* 13 is the negative-button code; the framework class exposes no constant for it. */callback.onFailure(code==BiometricPrompt.BIOMETRIC_ERROR_CANCELED||code==BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED||code==13);}
    @Override public void onAuthenticationFailed(){}
   });
   }catch(IllegalArgumentException refused){
    // "Only Strong biometrics supported with crypto" and the other combinations a vendor ROM
    // refuses: the caller falls back to the password instead of the app dying on the main thread.
    callback.onFailure(false);
   }catch(IllegalStateException busy){
    callback.onFailure(false);
   }catch(RuntimeException other){
    callback.onFailure(false);
   }
   return;
  }
  callback.onFailure(false);
 }
}
