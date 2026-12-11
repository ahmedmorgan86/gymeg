package com.pushtorq.members;

import android.app.Activity;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.util.Collections;

/**
 * Answers the member app's fingerprint paths the same way NotificationBridge
 * answers its own fixed URLs: same-origin paths answered locally, never a
 * JavaScript interface. In a browser these are ordinary 404s, so the web row and
 * the sign-in button hide themselves.
 *
 *   GET /__gymeg/biometric                 -> {"state","ready","enrolled"}
 *   GET /__gymeg/biometric/on              -> enrols the device token, then the state
 *   GET /__gymeg/biometric/off             -> revokes the device token, then the state
 *   GET /__gymeg/biometric/enroll          -> same as /on
 *   GET /__gymeg/biometric/signin/state    -> {"available","label","strong"}
 *   GET /__gymeg/biometric/signin          -> {"status":"signed_in"|"cancelled"|"no_credential"|"expired"}
 *
 * The two flows block until the prompt and the server round trip finish, because
 * the page waits on the answer: the WebView calls this on a background thread, so
 * the prompt itself still runs on the UI thread through Flow.
 */
final class BiometricBridge {
 private BiometricBridge(){}

 /** The work the bridge cannot do inline; implemented by MainActivity. */
 interface Flow{
  /** Prompts, registers the device with the server and seals the token; returns a status. */
  String enrollBiometric();
  /** Prompts, opens the sealed token and trades it for a member session; returns a status. */
  String signInBiometric();
  /** Revokes the device server-side and drops the sealed token. */
  void revokeBiometric();
 }

 private static final String PATH="__gymeg/biometric";

 static WebResourceResponse intercept(final Activity activity,final Uri uri,final Flow flow){
  if(activity==null||uri==null)return null;
  String path=uri.getPath();
  if(path==null)return null;
  String trimmed=path.startsWith("/")?path.substring(1):path;
  if(!trimmed.startsWith(PATH))return null;
  String rest=trimmed.substring(PATH.length());
  if(!rest.isEmpty()&&!rest.equals("/on")&&!rest.equals("/off")&&!rest.equals("/enroll")&&!rest.equals("/signin")&&!rest.equals("/signin/state"))return null;

  SharedPreferences prefs=activity.getSharedPreferences(BiometricGate.PREFS,Activity.MODE_PRIVATE);
  if(rest.equals("/off")){
   if(flow!=null)flow.revokeBiometric();
   prefs.edit().putBoolean(BiometricGate.ENABLED,false).apply();
  }
  if(rest.equals("/on")||rest.equals("/enroll")){
   // The answer comes from the enrolment that just ran, never from a later read: a state read
   // taken a moment after the write is how the first tap used to report off after landing.
   String status=flow==null?"no_credential":flow.enrollBiometric();
   if("enrolled".equals(status))prefs.edit().putBoolean(BiometricGate.ENABLED,true).apply();
   return json(200,"{\"state\":\""+("enrolled".equals(status)?"on":"off")+"\",\"reason\":\""+status+"\"}");
  }
  if(rest.equals("/signin/state")){
   boolean available=BiometricCredential.enrolled(activity)&&BiometricGate.deviceReady(activity);
   boolean strong=BiometricGate.strongReady(activity);
   String label=BiometricCredential.enrolled(activity)?escape(BiometricCredential.memberName(activity)):"";
   return json(200,"{\"available\":"+(available?"true":"false")+",\"label\":\""+label+"\",\"strong\":"+(strong?"true":"false")+"}");
  }
  if(rest.equals("/signin")){
   String status=flow==null?"no_credential":flow.signInBiometric();
   if(status==null||status.isEmpty())status="cancelled";
   return json(200,"{\"status\":\""+status+"\"}");
  }
  boolean enabled=prefs.getBoolean(BiometricGate.ENABLED,false);
  boolean ready=BiometricGate.deviceReady(activity);
  boolean enrolled=BiometricCredential.enrolled(activity);
  return json(200,"{\"state\":\""+(enabled?"on":"off")+"\",\"ready\":"+(ready?"true":"false")+",\"enrolled\":"+(enrolled?"true":"false")+"}");
 }

 /** Minimal JSON string escape for the one free-text field the bridge echoes. */
 private static String escape(String value){
  if(value==null)return "";
  StringBuilder out=new StringBuilder(value.length()+8);
  for(int i=0;i<value.length();i++){
   char ch=value.charAt(i);
   if(ch=='"'||ch=='\\')out.append('\\').append(ch);
   else if(ch<' ')out.append(String.format("\\u%04x",(int)ch));
   else out.append(ch);
  }
  return out.toString();
 }

 private static WebResourceResponse json(int status,String body){
  return new WebResourceResponse("application/json","UTF-8",status,status==200?"OK":"Accepted",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(body.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
 }
}
