package com.pushtorq.members;

import android.app.Application;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;

/**
 * Installs the crash handler before any Activity is created, so a class that fails to verify
 * still leaves a trace behind. Preferences are not enough for that: a process that dies during
 * verification can take the queued write with it, which is exactly what "no trace recorded"
 * meant on the first diagnostic build. The trace goes to a file with an fsync behind it, to
 * Log.e, and only then to the screen.
 */
public final class CrashLog extends Application {
 static final String FILE = "last-crash.txt";

 @Override public void onCreate(){
  super.onCreate();
  final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
  Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler(){
   @Override public void uncaughtException(Thread thread, Throwable error){
    String trace = describe(error);
    write(trace);
    Log.e("GymEGCrash", trace);
    try{ CrashReportActivity.show(CrashLog.this, trace); }catch(Throwable ignored){}
    if(previous != null){ try{ previous.uncaughtException(thread, error); }catch(Throwable ignored){} }
    else android.os.Process.killProcess(android.os.Process.myPid());
   }
  });
 }

 static String describe(Throwable error){
  StringWriter buffer = new StringWriter();
  PrintWriter writer = new PrintWriter(buffer);
  writer.println("version " + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")");
  writer.println("Android " + android.os.Build.VERSION.RELEASE + " (API " + android.os.Build.VERSION.SDK_INT + ")");
  writer.println(android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL);
  writer.println();
  if(error == null) writer.println("no Throwable was handed to the handler");
  else error.printStackTrace(writer);
  writer.flush();
  return buffer.toString();
 }

 /** Synchronous on purpose: the process is about to die. */
 static void write(String trace){
  FileOutputStream out = null;
  try{
   out = new FileOutputStream(new File(currentDir(), FILE), false);
   out.write(trace.getBytes("UTF-8"));
   out.flush();
   out.getFD().sync();
  }catch(Throwable ignored){}
  finally{ if(out != null){ try{ out.close(); }catch(Throwable ignored){} } }
 }

 static String read(){
  try{
   File file = new File(currentDir(), FILE);
   if(!file.exists()) return null;
   byte[] bytes = new byte[(int) file.length()];
   java.io.FileInputStream in = new java.io.FileInputStream(file);
   try{ int read = in.read(bytes); return read > 0 ? new String(bytes, 0, read, "UTF-8") : null; }
   finally{ in.close(); }
  }catch(Throwable ignored){ return null; }
 }

 static void clear(){ try{ new File(currentDir(), FILE).delete(); }catch(Throwable ignored){} }

 private static File currentDir(){
  File dir = CrashReportActivity.appContext != null ? CrashReportActivity.appContext.getFilesDir() : null;
  if(dir == null) dir = new File("/data/data/com.pushtorq.members/files");
  return dir;
 }
}
