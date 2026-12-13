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

import java.io.BufferedReader;
import java.io.InputStreamReader;

/**
 * Diagnostic screen: the trace from the crash file, plus the tail of this process's logcat,
 * which is where a VerifyError or NoClassDefFoundError names the class it could not resolve.
 * Everything here is best effort - a screen that throws while showing a crash would be worse
 * than no screen at all - so each part is guarded on its own.
 */
public final class CrashReportActivity extends Activity {
 static Context appContext;

 static void show(Context context, String trace){
  appContext = context.getApplicationContext();
  Intent intent = new Intent(context, CrashReportActivity.class);
  intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
  intent.putExtra("trace", trace);
  context.startActivity(intent);
 }

 /** Shown on a normal launch when the previous run left a trace behind, then cleared. */
 static boolean showIfCrashed(Activity activity){
  appContext = activity.getApplicationContext();
  String trace = CrashLog.read();
  if(trace == null) return false;
  CrashLog.clear();
  show(activity, trace);
  activity.finish();
  return true;
 }

 @Override protected void onCreate(Bundle state){
  super.onCreate(state);
  appContext = getApplicationContext();
  String trace = getIntent() != null ? getIntent().getStringExtra("trace") : null;
  if(trace == null) trace = CrashLog.read();
  if(trace == null) trace = "no trace recorded";
  CrashLog.clear();
  LinearLayout layout = new LinearLayout(this);
  layout.setOrientation(LinearLayout.VERTICAL);
  layout.setBackgroundColor(Color.rgb(18, 16, 28));
  layout.setPadding(24, 56, 24, 24);
  TextView title = new TextView(this);
  title.setText("GymEG crash report\nصور الشاشة دي كلها وابعتها");
  title.setTextColor(Color.rgb(245, 243, 255));
  title.setTextSize(18);
  title.setGravity(Gravity.CENTER);
  layout.addView(title);
  TextView body = new TextView(this);
  body.setText(trace + "\n\n---- logcat ----\n" + logcatTail());
  body.setTextColor(Color.rgb(255, 210, 210));
  body.setTextSize(11);
  body.setTextIsSelectable(true);
  body.setMovementMethod(new ScrollingMovementMethod());
  ScrollView scroll = new ScrollView(this);
  scroll.addView(body);
  layout.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1f));
  setContentView(layout);
 }

 /** Last 50 lines of this process's log, which carry the VerifyError the trace may not name. */
 private static String logcatTail(){
  StringBuilder out = new StringBuilder();
  Process process = null;
  try{
   process = Runtime.getRuntime().exec(new String[]{"logcat","-d","-t","50"});
   BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()));
   String line;
   int lines = 0;
   while((line = reader.readLine()) != null && lines++ < 50) out.append(line).append('\n');
  }catch(Throwable failure){
   out.append("logcat unavailable: ").append(failure.getClass().getSimpleName());
  }finally{
   if(process != null){ try{ process.destroy(); }catch(Throwable ignored){} }
  }
  return out.length() == 0 ? "(empty)" : out.toString();
 }
}
