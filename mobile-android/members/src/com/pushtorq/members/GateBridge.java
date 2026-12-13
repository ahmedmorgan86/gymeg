package com.pushtorq.members;

import android.app.Activity;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;

/**
 * The only door from the launch path to the biometric gate, and it never lets the gate take the
 * app down. Everything here is reflective on purpose: naming BiometricGate (or any class it
 * touches) in a signature or a field would load it during verification of this class, and a
 * class-load failure happens before any try/catch can run. If anything at all goes wrong -
 * the class missing, a method renamed, a Throwable from the prompt - the caller is told to fall
 * back to phone and PIN, which always works.
 */
final class GateBridge {
 interface Host { void onUnlocked(); void onFallback(); }

 private GateBridge(){}

 private static Class<?> gate() throws Exception {
  return Class.forName("com.pushtorq.members.BiometricGate");
 }

 /** True only when the gate class loads and says the device is ready; anything else is a no. */
 static boolean deviceReady(Activity activity){
  try{
   Method m=gate().getDeclaredMethod("deviceReady",Activity.class);
   m.setAccessible(true);
   Object ready=m.invoke(null,activity);
   return Boolean.TRUE.equals(ready);
  }catch(Throwable ignored){return false;}
 }

 /** Ask for the gate. Success and fallback are both guaranteed to be called exactly once. */
 static void unlock(final Activity activity,final String title,final String negative,final Host host){
  try{
   final Class<?> gate=gate();
   Class<?> callbackType=Class.forName("com.pushtorq.members.BiometricGate$Callback");
   Object callback=Proxy.newProxyInstance(gate.getClassLoader(),new Class<?>[]{callbackType},new InvocationHandler(){
    private boolean done;
    @Override public Object invoke(Object proxy,Method method,Object[] args){
     if(done)return null;
     String name=method.getName();
     if("onSuccess".equals(name)){done=true;host.onUnlocked();return null;}
     if("onFailure".equals(name)){done=true;host.onFallback();return null;}
     return null;
    }
   });
   Method prompt=gate.getDeclaredMethod("prompt",Activity.class,String.class,String.class,callbackType);
   prompt.setAccessible(true);
   prompt.invoke(null,activity,title,negative,callback);
  }catch(Throwable failure){
   host.onFallback();
  }
 }
}
