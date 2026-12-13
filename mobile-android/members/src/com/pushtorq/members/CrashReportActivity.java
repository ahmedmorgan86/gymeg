package com.pushtorq.members;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.text.method.ScrollingMovementMethod;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * Diagnostic build only: shows the stack trace that killed the app on a plain screen, so a
 * screenshot carries the reason without adb, a server or any user data. The trace is written
 * to SharedPreferences before this screen opens, so it survives the process dying and appears
 * again on the next launch.
 */
public final class CrashReportActivity extends Activity {
 static final String PREFS = "gymeg_crash", KEY = "last";

 static void install(final Context context){
  final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
  Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler(){
   @Override public void uncaughtException(Thread thread, Throwable error){
    try{
     java.io.StringWriter buffer = new java.io.StringWriter();
     error.printStackTrace(new java.io.PrintWriter(buffer));
     String trace = "version " + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")"
      + "\nAndroid " + android.os.Build.VERSION.RELEASE + " (API " + android.os.Build.VERSION.SDK_INT + ")"
      + "\n" + android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL
      + "\n\n" + buffer.toString();
     context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, trace).apply();
     Intent show = new Intent(context, CrashReportActivity.class);
     show.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
     context.startActivity(show);
    }catch(Throwable ignored){}
    if(previous != null) previous.uncaughtException(thread, error);
    else android.os.Process.killProcess(android.os.Process.myPid());
   }
  });
 }

 /** Shown on a normal launch when the previous run died, then cleared. */
 static boolean showIfCrashed(Activity activity){
  String trace = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null);
  if(trace == null) return false;
  activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).apply();
  activity.startActivity(new Intent(activity, CrashReportActivity.class));
  activity.finish();
  return true;
 }

 @Override protected void onCreate(Bundle state){
  super.onCreate(state);
  String trace = getIntent().getStringExtra("trace");
  if(trace == null) trace = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "no trace recorded");
  getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).apply();
  LinearLayout layout = new LinearLayout(this);
  layout.setOrientation(LinearLayout.VERTICAL);
  layout.setBackgroundColor(Color.rgb(18, 16, 28));
  layout.setPadding(32, 64, 32, 32);
  TextView title = new TextView(this);
  title.setText("GymEG crash report\nصور الشاشة دي وابعتها");
  title.setTextColor(Color.rgb(245, 243, 255));
  title.setTextSize(20);
  title.setGravity(Gravity.CENTER);
  layout.addView(title);
  TextView body = new TextView(this);
  body.setText(trace);
  body.setTextColor(Color.rgb(255, 210, 210));
  body.setTextSize(12);
  body.setMovementMethod(new ScrollingMovementMethod());
  body.setTextIsSelectable(true);
  ScrollView scroll = new ScrollView(this);
  scroll.addView(body);
  layout.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1f));
  setContentView(layout);
 }
}
