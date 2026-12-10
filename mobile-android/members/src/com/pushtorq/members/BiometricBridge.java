package com.pushtorq.members;

import android.app.Activity;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.util.Collections;

/**
 * Lets the member app read and turn off fingerprint unlock, the same way
 * NotificationBridge answers its own fixed URLs: two same-origin paths are
 * answered locally and never reach the network. No JavaScript interface.
 *
 *   GET /__gymeg/biometric      -> {"state":"on"|"off","ready":true|false}
 *   GET /__gymeg/biometric/on   -> turns the flag on when the device has an enrolled
 *                                  biometric, {"state":"on"|"off","ready":...}
 *   GET /__gymeg/biometric/off  -> clears the flag, {"state":"off","ready":...}
 *
 * In a browser these paths are ordinary 404s, so the web row hides itself.
 */
final class BiometricBridge {
 private BiometricBridge(){}

 private static final String PATH="__gymeg/biometric";

 static WebResourceResponse intercept(final Activity activity,final Uri uri){
  if(activity==null||uri==null)return null;
  String path=uri.getPath();
  if(path==null)return null;
  String trimmed=path.startsWith("/")?path.substring(1):path;
  if(!trimmed.equals(PATH)&&!trimmed.equals(PATH+"/on")&&!trimmed.equals(PATH+"/off"))return null;
  SharedPreferences prefs=activity.getSharedPreferences(BiometricGate.PREFS,Activity.MODE_PRIVATE);
  if(trimmed.endsWith("/off"))prefs.edit().putBoolean(BiometricGate.ENABLED,false).apply();
  // Turning it on is only honoured on a device that can actually unlock: no enrolled
  // biometric means the flag would strand the member at a prompt that cannot succeed.
  if(trimmed.endsWith("/on")&&BiometricGate.deviceReady(activity))prefs.edit().putBoolean(BiometricGate.ENABLED,true).apply();
  boolean enabled=prefs.getBoolean(BiometricGate.ENABLED,false);
  boolean ready=BiometricGate.deviceReady(activity);
  String json="{\"state\":\""+(enabled?"on":"off")+"\",\"ready\":"+(ready?"true":"false")+"}";
  return new WebResourceResponse("application/json","UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(json.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
 }
}
