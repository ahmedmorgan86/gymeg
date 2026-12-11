package com.pushtorq.management;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Fingerprint sign-in for the staff app, answered inside the WebView.
 *
 *   GET /__gymeg/biometric                -> {"state":"on"|"off","ready":bool,"enrolled":bool}
 *   GET /__gymeg/biometric/on             -> enrols this device, then the state
 *   GET /__gymeg/biometric/off            -> revokes this device, then the state
 *   GET /__gymeg/biometric/signin/state   -> {"available":bool,"strong":bool,"label":str}
 *   GET /__gymeg/biometric/signin         -> prompts, exchanges, {"status":...}
 *
 * No JavaScript interface is added: like the notification and announcement
 * bridges these are same-origin paths the shell answers locally, so the page
 * never holds the device token and nothing is exposed to injected script.
 */
final class BiometricBridge {
 interface Flow{
  String enrollBiometric();
  String signInBiometric();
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
  if(!rest.isEmpty()&&!rest.equals("/on")&&!rest.equals("/enroll")&&!rest.equals("/off")&&!rest.equals("/signin")&&!rest.equals("/signin/state"))return null;

  try{
  SharedPreferences prefs=activity.getSharedPreferences(BiometricGate.PREFS,Activity.MODE_PRIVATE);
  if(rest.equals("/off")){
   if(flow!=null)flow.revokeBiometric();
   prefs.edit().putBoolean(BiometricGate.ENABLED,false).apply();
   return json(200,"{\"state\":\"off\"}");
  }
  if(rest.equals("/on")||rest.equals("/enroll")){
   // The answer comes from the enrolment that just ran, never from a later read: a state read
   // taken a moment after the write is how the first tap used to report off after landing.
   String status=flow==null?"no_credential":flow.enrollBiometric();
   if("enrolled".equals(status))prefs.edit().putBoolean(BiometricGate.ENABLED,true).apply();
   return json(200,"{\"state\":\""+("enrolled".equals(status)?"on":"off")+"\",\"reason\":\""+status+"\"}");
  }
  if(rest.equals("/signin/state")){
   boolean enrolled=BiometricCredential.enrolled(activity);
   boolean ready=BiometricGate.deviceReady(activity);
   boolean strong=BiometricGate.strongReady(activity);
   String label=enrolled?escape(BiometricCredential.accountLabel(activity)):"";
   return json(200,"{\"available\":"+((enrolled&&ready)?"true":"false")+",\"strong\":"+(strong?"true":"false")+",\"label\":\""+label+"\"}");
  }
  if(rest.equals("/signin")){
   String status=flow==null?"no_credential":flow.signInBiometric();
   if(status==null||status.isEmpty())status="cancelled";
   return json(200,"{\"status\":\""+status+"\"}");
  }
  boolean enrolled=BiometricCredential.enrolled(activity);
  boolean ready=BiometricGate.deviceReady(activity);
  boolean enabled=prefs.getBoolean(BiometricGate.ENABLED,false);
  return json(200,"{\"state\":\""+(enabled?"on":"off")+"\",\"ready\":"+(ready?"true":"false")+",\"enrolled\":"+(enabled?"true":"false")+"}");
  }catch(Throwable t){
   // A bridge failure must reach the page as a state, never as a dead process.
   return json(200,"{\"state\":\"off\",\"ready\":false,\"enrolled\":false}");
  }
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
  return new WebResourceResponse("application/json","UTF-8",status,status==200?"OK":"Accepted",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
 }
}
