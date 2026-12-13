package com.pushtorq.management;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Device-bound staff credential for fingerprint sign-in.
 *
 * The secret is 32 random bytes made on this device. It is sealed with an
 * Android Keystore AES-256-GCM key whose every use requires a biometric, so the
 * ciphertext on disk is useless without the member's fingerprint, and enrolling
 * a new fingerprint invalidates the key. The secret leaves the device only to be
 * exchanged with the server for a staff session; the server is expected to keep
 * a hash of it, never the secret itself.
 *
 * This class holds no policy: the caller authenticates first (BiometricGate with
 * the Cipher from encryptCipher/decryptCipher) and only then reads or writes.
 */
final class BiometricCredential {
 static final String PREFS="gymeg_staff_biometric_credential", CIPHERTEXT="ciphertext", IV="iv", LABEL="account_label";
 private static final String ALIAS="gymeg-staff-biometric-signin", KEYSTORE="AndroidKeyStore";

 private BiometricCredential(){}

 /** True when a sealed secret exists on this device. */
 static boolean enrolled(Context c){
  if(c==null)return false;
  SharedPreferences p=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
  return p.contains(CIPHERTEXT)&&p.contains(IV);
 }

 /** A fresh enrolment secret: 32 random bytes, base64url without padding. */
 static String newSecret(){
  byte[] raw=new byte[32];
  new SecureRandom().nextBytes(raw);
  return Base64.encodeToString(raw,Base64.NO_WRAP|Base64.URL_SAFE|Base64.NO_PADDING);
 }

 /** Sealing cipher; pass it to the prompt as the CryptoObject. */
 static Cipher encryptCipher() throws Exception{
  try{return encryptOnce();}
  catch(Exception first){if(!deadKey(first))throw first;dropKey();return encryptOnce();}
 }

 private static Cipher encryptOnce() throws Exception{
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.ENCRYPT_MODE,key());
  return cipher;
 }

 /** Opening cipher; pass it to the prompt as the CryptoObject. */
 static Cipher decryptCipher(Context c) throws Exception{
  try{return decryptOnce(c);}
  catch(Exception first){if(!deadKey(first))throw first;dropKey();return decryptOnce(c);}
 }

 private static Cipher decryptOnce(Context c) throws Exception{
  SharedPreferences p=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
  String iv=p.getString(IV,null);
  if(iv==null)throw new IllegalStateException("no stored credential");
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(iv,Base64.NO_WRAP)));
  return cipher;
 }

 /**
  * A key the system has thrown away: the person enrolled a new biometric, or the lock changed, and
  * the old key can never be used again. UserNotAuthenticatedException is deliberately not here -
  * that one means the key is healthy and waiting for the prompt, and deleting it would destroy a
  * credential that works.
  */
 private static boolean deadKey(Throwable t){
  for(Throwable e=t;e!=null;e=e.getCause()){
   if(e instanceof android.security.keystore.KeyPermanentlyInvalidatedException)return true;
   if(e instanceof java.security.UnrecoverableKeyException)return true;
  }
  return false;
 }

 private static void dropKey(){
  try{KeyStore store=KeyStore.getInstance(KEYSTORE);store.load(null);if(store.containsAlias(ALIAS))store.deleteEntry(ALIAS);}catch(Exception ignored){}
 }

 /** Seals the token with the cipher the person just authenticated, beside the name the server gave. */
 static void store(Context c,String token,String accountLabel,Cipher cipher) throws Exception{
  byte[] sealed=cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
  c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit()
   .putString(CIPHERTEXT,Base64.encodeToString(sealed,Base64.NO_WRAP))
   .putString(IV,Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP))
   .putString(LABEL,accountLabel==null?"":accountLabel).apply();
 }

 /** The account label the server returned at enrolment, for the sign-in button; empty when unknown. */
 static String accountLabel(Context c){
  if(c==null)return "";
  return c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).getString(LABEL,"");
 }

 /** Opens the stored secret with the cipher the person just authenticated. */
 static String open(Context c,Cipher cipher) throws Exception{
  String sealed=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).getString(CIPHERTEXT,null);
  if(sealed==null)throw new IllegalStateException("no stored credential");
  return new String(cipher.doFinal(Base64.decode(sealed,Base64.NO_WRAP)),StandardCharsets.UTF_8);
 }

 /** Drops the keystore key alone; a stored credential is left where it is. */
 static void clearKey(Context c){
  try{KeyStore store=KeyStore.getInstance(KEYSTORE);store.load(null);if(store.containsAlias(ALIAS))store.deleteEntry(ALIAS);}catch(Exception ignored){}
 }

 /** Drops the sealed secret and the key behind it. */
 static void clear(Context c){
  if(c!=null)c.getSharedPreferences(PREFS,Context.MODE_PRIVATE).edit().clear().apply();
  try{
   KeyStore store=KeyStore.getInstance(KEYSTORE);
   store.load(null);
   if(store.containsAlias(ALIAS))store.deleteEntry(ALIAS);
  }catch(Exception ignored){}
 }

 private static SecretKey key() throws Exception{
  KeyStore store=KeyStore.getInstance(KEYSTORE);
  store.load(null);
  KeyStore.Entry entry=store.getEntry(ALIAS,null);
  if(entry instanceof KeyStore.SecretKeyEntry)return ((KeyStore.SecretKeyEntry)entry).getSecretKey();
  KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,KEYSTORE);
  KeyGenParameterSpec.Builder spec=new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
   .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
   .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
   .setKeySize(256)
   .setUserAuthenticationRequired(true)
   .setInvalidatedByBiometricEnrollment(true);
  if(Build.VERSION.SDK_INT>=30)spec.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);
  generator.init(spec.build());
  return generator.generateKey();
 }
}
