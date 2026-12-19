package com.pushtorq.management;
import android.app.Activity;
import android.app.AlarmManager;
import android.os.Bundle;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/** Authenticated management HTTPS shell. Notifications use strict URL interception; camera requires runtime consent. */
public final class MainActivity extends Activity implements BiometricBridge.Flow {
 private static final String HOST=BuildConfig.WEB_HOST;
 private static final String HOME="https://"+HOST+"/clubs";
 private FrameLayout root; private LinearLayout gatePanel; private android.widget.ImageView splash;private android.webkit.ValueCallback<Uri[]> fileCallback;private android.webkit.PermissionRequest cameraRequest;private static final int PICK_FILE=7001,CAMERA_PERMISSION=7002;
 private WebView web; private ProgressBar progress; private LinearLayout error;
 private static boolean trusted(Uri uri){return uri!=null&&"https".equals(uri.getScheme())&&HOST.equalsIgnoreCase(uri.getHost())&&(uri.getPort()==-1||uri.getPort()==443)&&uri.getUserInfo()==null;}
 private void openExternal(Uri uri){if(uri==null||!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null||(uri.getPort()!=-1&&uri.getPort()!=443))return;try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,uri));}catch(Exception e){android.widget.Toast.makeText(this,"تعذر فتح الرابط / Cannot open link",android.widget.Toast.LENGTH_LONG).show();}}
 // GoTrue endpoint of the fresh Supabase target; the previous entry named a
 // retired project host and would have permitted auth traffic to it.
 // Nothing off the club's own origin is let through here any more. This allowlist used to name a
 // Supabase auth host; sign-in moved to gymeg.com, no build loads that host, and a door nothing
 // walks through is a door with no reason to stay open.
 private static boolean authResource(Uri u){return false;}
 // A provider avatar (Google, GitHub, Gravatar) is a picture on another host, and the
 // shell blocks cross-origin traffic, so the account avatar arrived as a broken image
 // inside the app while the same page showed it in a browser. Pictures only: the
 // allowlist covers image hosts, never a document or a script.
 private static boolean imageResource(Uri u){if(u==null||!"https".equals(u.getScheme())||u.getUserInfo()!=null||(u.getPort()!=-1&&u.getPort()!=443))return false;String h=u.getHost();if(h==null)return false;h=h.toLowerCase(java.util.Locale.ROOT);return h.equals("googleusercontent.com")||h.endsWith(".googleusercontent.com")||h.endsWith(".githubusercontent.com")||h.equals("gravatar.com")||h.endsWith(".gravatar.com");}
 private static boolean memberPage(Uri uri){String path=uri.getPath();return trusted(uri)&&path!=null;}
 // Google sign-in runs in the system browser (Chrome cookies, not the
 // WebView's). The app sends only a SHA-256 challenge here; the matching
 // verifier stays in memory and is presented once at the handoff exchange.
 private static final String OAUTH_CLIENT="android-management";
 // singleTask delivers the App Link to THIS activity via onNewIntent, and the
 // pending verifier lives in app-private prefs: an activity recreation or
 // process death during the system-browser flow no longer loses the proof.
 // Entries are single-use and expire with the server-side flow (10 minutes).
 private static final String OAUTH_PREFS="gymeg_oauth",PENDING_VERIFIER="pending_verifier",PENDING_AT="pending_at",PENDING_CODE="pending_code",PENDING_CODE_AT="pending_code_at";
 private static final long PENDING_TTL_MS=600000L;
 private static boolean oauthStart(Uri uri){return trusted(uri)&&"/api/auth/google".equals(uri.getPath());}
 private static final String CALLBACK_PATH="/auth/mobile/callback/management";
 private static boolean handoffLink(Uri uri){return trusted(uri)&&CALLBACK_PATH.equals(uri.getPath());}
 private static String newVerifier(){byte[] b=new byte[32];new java.security.SecureRandom().nextBytes(b);return android.util.Base64.encodeToString(b,android.util.Base64.URL_SAFE|android.util.Base64.NO_WRAP|android.util.Base64.NO_PADDING);}
 private static String sha256Base64Url(String s){try{return android.util.Base64.encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8")),android.util.Base64.URL_SAFE|android.util.Base64.NO_WRAP|android.util.Base64.NO_PADDING);}catch(Exception e){return "";}}
 // The code travels with the verifier. A dead WebView renderer recreates the activity, and the
// intent that carried the code is gone by then, so the exchange used to be dropped and the app
// came back to the sign-in screen with a valid verifier and nothing to spend it on.
 private void savePendingCode(String c){getSharedPreferences(OAUTH_PREFS,MODE_PRIVATE).edit().putString(PENDING_CODE,c).putLong(PENDING_CODE_AT,System.currentTimeMillis()).apply();}
 private String readPendingCode(){android.content.SharedPreferences p=getSharedPreferences(OAUTH_PREFS,MODE_PRIVATE);String c=p.getString(PENDING_CODE,null);long at=p.getLong(PENDING_CODE_AT,0);if(c==null)return null;if(System.currentTimeMillis()-at>PENDING_TTL_MS){p.edit().remove(PENDING_CODE).remove(PENDING_CODE_AT).apply();return null;}return c;}
 private void clearPendingCode(){getSharedPreferences(OAUTH_PREFS,MODE_PRIVATE).edit().remove(PENDING_CODE).remove(PENDING_CODE_AT).apply();}
 private boolean resumePendingExchange(){String c=readPendingCode();if(c==null)return false;String v=readPendingVerifier();if(v==null){clearPendingCode();return false;}if(inflightVerifier!=null||installingVerifier!=null)return true;inflightVerifier=v;exchange(c,v);return true;}
 private void savePendingVerifier(String v){getSharedPreferences(OAUTH_PREFS,MODE_PRIVATE).edit().putString(PENDING_VERIFIER,v).putLong(PENDING_AT,System.currentTimeMillis()).apply();}
 // The proof is read without deleting: a malformed or unrelated intent, or a
 // failed exchange, must never cancel an in-flight sign-in. It is cleared
 // only after a successful bound exchange, and only if it still matches (a
 // stale response cannot erase a newer flow's proof).
 private String readPendingVerifier(){android.content.SharedPreferences p=getSharedPreferences(OAUTH_PREFS,MODE_PRIVATE);String v=p.getString(PENDING_VERIFIER,null);long at=p.getLong(PENDING_AT,0);if(v==null)return null;if(System.currentTimeMillis()-at>PENDING_TTL_MS){p.edit().remove(PENDING_VERIFIER).remove(PENDING_AT).apply();return null;}return v;}
 private void clearPendingVerifierIfMatches(String v){android.content.SharedPreferences p=getSharedPreferences(OAUTH_PREFS,MODE_PRIVATE);if(v.equals(p.getString(PENDING_VERIFIER,null)))p.edit().remove(PENDING_VERIFIER).remove(PENDING_AT).apply();}
 // A response is acted on only while its attempt still owns the pending
 // proof: a superseded or already-completed attempt must neither install
 // a cookie nor navigate away (duplicate callbacks race 204/401).
 private boolean attemptCurrent(String verifier){String v=readPendingVerifier();return v!=null&&v.equals(verifier);}
 // Explicit attempt phases (in-memory; process death degrades to the
 // persisted proof, and the server-side code is single-use anyway):
 //   inflightVerifier    - one exchange per pending attempt; a duplicate
 //                         intent (in either active phase) or a stale
 //                         response for any other verifier is ignored outright.
 //   installingVerifier  - cookie install in flight; a new flow cannot
 //                         start over it, and a stale setCookie completion
 //                         for another attempt is ignored.
 private String inflightVerifier,installingVerifier;
 private void startOAuth(Uri uri){if(inflightVerifier!=null||installingVerifier!=null)return;String verifier=newVerifier();savePendingVerifier(verifier);Uri out=uri.buildUpon().appendQueryParameter("client",OAUTH_CLIENT).appendQueryParameter("hc",sha256Base64Url(verifier)).build();openExternal(out);}
 // Returns true when the intent carried a handoff link (whether or not the
 // exchange later succeeds); the caller then skips the default loadHome().
 private boolean handleHandoffIntent(android.content.Intent intent){if(intent==null)return false;Uri uri=intent.getData();if(uri==null||!handoffLink(uri))return false;intent.setData(null);String code=uri.getQueryParameter("code");String client=uri.getQueryParameter("client");if(code==null||!code.matches("[A-Za-z0-9_-]{43}")||!OAUTH_CLIENT.equals(client)){clearPendingCode();web.loadUrl("https://"+HOST+"/sign-in?error=google_failed");return true;}savePendingCode(code);final String verifier=readPendingVerifier();if(verifier==null){clearPendingCode();clearPendingCode();web.loadUrl("https://"+HOST+"/sign-in?error=google_failed");return true;}if(inflightVerifier!=null||installingVerifier!=null)return true;inflightVerifier=verifier;exchange(code,verifier);return true;}
 private void exchange(final String code,final String verifier){new Thread(new Runnable(){@Override public void run(){try{java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+"/api/auth/mobile/exchange").openConnection();c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin","https://"+HOST);c.setDoOutput(true);c.setConnectTimeout(15000);c.setReadTimeout(15000);String body="{\"code\":\""+code+"\",\"verifier\":\""+verifier+"\",\"client\":\""+OAUTH_CLIENT+"\"}";c.getOutputStream().write(body.getBytes("UTF-8"));int status=c.getResponseCode();final String cookie=c.getHeaderField("Set-Cookie");c.disconnect();if(status==204&&cookie!=null&&cookie.startsWith("gymos_session=")){runOnUiThread(new Runnable(){@Override public void run(){if(!verifier.equals(inflightVerifier))return;inflightVerifier=null;if(!attemptCurrent(verifier))return;installingVerifier=verifier;CookieManager.getInstance().setCookie("https://"+HOST,cookie,new android.webkit.ValueCallback<Boolean>(){@Override public void onReceiveValue(Boolean accepted){if(!verifier.equals(installingVerifier))return;installingVerifier=null;if(Boolean.TRUE.equals(accepted)){clearPendingVerifierIfMatches(verifier);CookieManager.getInstance().flush();clearPendingCode();loadHome();}else if(attemptCurrent(verifier)){clearPendingCode();web.loadUrl("https://"+HOST+"/sign-in?error=google_failed");}}});}});}else{runOnUiThread(new Runnable(){@Override public void run(){if(!verifier.equals(inflightVerifier))return;inflightVerifier=null;if(attemptCurrent(verifier))clearPendingCode();web.loadUrl("https://"+HOST+"/sign-in?error=google_failed");}});}}catch(Exception e){runOnUiThread(new Runnable(){@Override public void run(){if(!verifier.equals(inflightVerifier))return;inflightVerifier=null;if(attemptCurrent(verifier))clearPendingCode();web.loadUrl("https://"+HOST+"/sign-in?error=google_failed");}});}}}).start();}
 @Override public void onCreate(Bundle state){super.onCreate(state);
  getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
  root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(18,16,28));setContentView(root);
  if(android.os.Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){@Override public WindowInsets onApplyWindowInsets(View v,WindowInsets insets){android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;}});}
  web=new WebView(this);root.addView(web,new FrameLayout.LayoutParams(-1,-1));
  progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);FrameLayout.LayoutParams pp=new FrameLayout.LayoutParams(-1,8);pp.gravity=android.view.Gravity.TOP;root.addView(progress,pp);progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.rgb(168,85,247)));
  splash=new android.widget.ImageView(this);splash.setImageResource(R.drawable.logo);int logoSize=(int)(128*getResources().getDisplayMetrics().density);root.addView(splash,new FrameLayout.LayoutParams(logoSize,logoSize,android.view.Gravity.CENTER));
  error=new LinearLayout(this);error.setOrientation(LinearLayout.VERTICAL);error.setGravity(android.view.Gravity.CENTER);error.setPadding(40,40,40,40);error.setBackgroundColor(Color.rgb(18,16,28));
  TextView title=new TextView(this);title.setText("تعذر فتح التطبيق. تحقق من الاتصال وصلاحية حسابك\nCheck connection and account access");title.setTextSize(21);title.setTextColor(Color.rgb(245,243,255));title.setGravity(android.view.Gravity.CENTER);error.addView(title);
  Button retry=new Button(this);retry.setText("إعادة المحاولة / Retry");retry.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View v){if(web!=null&&web.getUrl()!=null){error.setVisibility(View.GONE);web.setVisibility(View.VISIBLE);web.reload();}else loadHome();}});error.addView(retry);error.setVisibility(View.GONE);root.addView(error,new FrameLayout.LayoutParams(-1,-1));
  WebView.setWebContentsDebuggingEnabled(false);WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setSafeBrowsingEnabled(true);settings.setSupportMultipleWindows(true);settings.setJavaScriptCanOpenWindowsAutomatically(false);settings.setMediaPlaybackRequiresUserGesture(false);settings.setCacheMode(WebSettings.LOAD_NO_CACHE);settings.setUserAgentString(settings.getUserAgentString()+" GymEGManagerAndroid/1.1.9");web.clearCache(true);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onCreateWindow(WebView view,boolean dialog,boolean gesture,android.os.Message result){if(!gesture)return false;final WebView child=new WebView(MainActivity.this);child.getSettings().setJavaScriptEnabled(false);child.getSettings().setAllowFileAccess(false);child.getSettings().setAllowContentAccess(false);child.setWebViewClient(new WebViewClient(){private boolean handled=false;@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){Uri target=r.getUrl();if(!handled){handled=true;if(trusted(target)&&!target.getPath().endsWith(".apk"))web.loadUrl(target.toString());else openExternal(target);v.destroy();}return true;}});((WebView.WebViewTransport)result.obj).setWebView(child);result.sendToTarget();return true;}
   @Override public boolean onShowFileChooser(WebView view,android.webkit.ValueCallback<Uri[]> callback,WebChromeClient.FileChooserParams params){if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=callback;try{android.content.Intent intent=params.createIntent();intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);startActivityForResult(intent,PICK_FILE);return true;}catch(Exception e){fileCallback.onReceiveValue(null);fileCallback=null;return true;}}
   @Override public void onPermissionRequest(android.webkit.PermissionRequest request){if(!trusted(request.getOrigin())||request.getResources().length!=1||!android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(request.getResources()[0])){request.deny();return;}if(checkSelfPermission(android.Manifest.permission.CAMERA)==android.content.pm.PackageManager.PERMISSION_GRANTED){request.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE});return;}if(cameraRequest!=null)cameraRequest.deny();cameraRequest=request;requestPermissions(new String[]{android.Manifest.permission.CAMERA},CAMERA_PERMISSION);}
   @Override public void onProgressChanged(WebView v,int value){progress.setProgress(value);progress.setVisibility(value<100?View.VISIBLE:View.GONE);if(value>=100)splash.setVisibility(View.GONE);}});
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){if(oauthStart(request.getUrl())){startOAuth(request.getUrl());return true;}if(trusted(request.getUrl())&&request.getUrl().getPath()!=null&&request.getUrl().getPath().endsWith(".apk")){if(request.hasGesture())openExternal(request.getUrl());return true;}if(memberPage(request.getUrl()))return false;if(request.hasGesture())openExternal(request.getUrl());return true;}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){Uri u=request.getUrl();WebResourceResponse theme=applyPageTheme(u);if(theme!=null)return theme;WebResourceResponse notification=NotificationBridge.intercept(MainActivity.this,u);if(notification!=null)return notification;WebResourceResponse biometric=BiometricBridge.intercept(MainActivity.this,u,MainActivity.this);if(biometric!=null)return biometric;if(trusted(u)&&"/__native_announcements__".equals(u.getPath())){String payload=u.getQueryParameter("payload");if(payload!=null){promptForExactAlarmAccessIfNeeded(payload);new AnnouncementBridge(MainActivity.this).syncAnnouncements(payload);}return new WebResourceResponse("application/json","UTF-8",200,"OK",java.util.Collections.emptyMap(),new ByteArrayInputStream("{\"ok\":true}".getBytes()));}String asset=u.toString();if(trusted(u)||authResource(u)||imageResource(u)||asset.startsWith("blob:https://"+HOST+"/")||(asset.length()<8000000&&(asset.startsWith("data:image/png;base64,")||asset.startsWith("data:image/jpeg;base64,")||asset.startsWith("data:image/webp;base64,")||asset.startsWith("data:audio/wav;base64,")||asset.startsWith("data:audio/mpeg;base64,")||asset.startsWith("data:audio/mp3;base64,")||asset.startsWith("data:audio/ogg;base64,"))))return null;return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
   @Override public void onPageFinished(WebView v,String url){super.onPageFinished(v,url);if(splash!=null)splash.setVisibility(View.GONE);nudgeServiceWorker();applyThemeWatcher();}
   @Override public void onReceivedError(WebView v,WebResourceRequest request,WebResourceError e){if(request.isForMainFrame())showError();}
   @Override public void onReceivedHttpError(WebView v,WebResourceRequest request,WebResourceResponse response){if(request.isForMainFrame()&&response.getStatusCode()>=500)showError();}
   @Override public void onReceivedSslError(WebView v,SslErrorHandler handler,SslError e){handler.cancel();showError();}
   @Override public boolean onRenderProcessGone(WebView v,android.webkit.RenderProcessGoneDetail detail){((ViewGroup)v.getParent()).removeView(v);v.destroy();web=null;recreate();return true;}
  });
  // Never restore an externally supplied URL or save HTML/account data in the activity bundle.
  if(android.os.Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,new android.window.OnBackInvokedCallback(){@Override public void onBackInvoked(){handleBack();}});
  refreshFcmToken();if(!handleHandoffIntent(getIntent())&&!resumePendingExchange())startGate();rememberBuild();
 }
 private void refreshFcmToken(){try{com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token->getSharedPreferences("gymeg_fcm",MODE_PRIVATE).edit().putString("token",token).apply());}catch(Exception ignored){}}
 private void loadHome(){error.setVisibility(View.GONE);web.setVisibility(View.VISIBLE);String target=getIntent()!=null?getIntent().getStringExtra("gymeg_url"):null;web.loadUrl(("/member".equals(target)?"https://"+HOST+"/member":"/support-requests".equals(target)?"https://"+HOST+"/support-requests":HOME)+buildQuery());}
 @Override protected void onNewIntent(android.content.Intent intent){super.onNewIntent(intent);setIntent(intent);if(intent==null)return;if(handleHandoffIntent(intent))return;if("com.pushtorq.management.OPEN_FCM".equals(intent.getAction()))loadHome();}
 private void showError(){if(splash!=null)splash.setVisibility(View.GONE);runOnUiThread(new Runnable(){@Override public void run(){progress.setVisibility(View.GONE);web.setVisibility(View.GONE);error.setVisibility(View.VISIBLE);}});}
 private void handleBack(){if(web!=null){web.evaluateJavascript("(function(){var b=document.querySelector('.modal-backdrop button[aria-label], .mobile-overlay');if(b){b.click();return true;}return false;})()",val->{if(!"true".equals(val)){if(web.canGoBack())web.goBack();else finish();}});}else finish();}
 @Override public void onBackPressed(){handleBack();}
 private void promptForExactAlarmAccessIfNeeded(String payload){if(android.os.Build.VERSION.SDK_INT<android.os.Build.VERSION_CODES.S)return;AlarmManager am=(AlarmManager)getSystemService(ALARM_SERVICE);if(am==null||am.canScheduleExactAlarms())return;boolean hasEnabled=false;try{JSONArray schedules=new JSONArray(payload);for(int i=0;i<schedules.length();i++){JSONObject item=schedules.optJSONObject(i);if(item!=null&&item.optBoolean("enabled",true)){hasEnabled=true;break;}}}catch(Exception ignored){}if(!hasEnabled)return;runOnUiThread(()->{AlarmManager current=(AlarmManager)getSystemService(ALARM_SERVICE);if(current==null||current.canScheduleExactAlarms())return;android.content.SharedPreferences prefs=getSharedPreferences("gymeg_announcements",MODE_PRIVATE);long lastPrompt=prefs.getLong("exact_alarm_prompt_at",0L);if(System.currentTimeMillis()-lastPrompt<24L*60L*60L*1000L)return;prefs.edit().putLong("exact_alarm_prompt_at",System.currentTimeMillis()).apply();new android.app.AlertDialog.Builder(MainActivity.this).setTitle(R.string.exact_alarm_title).setMessage(R.string.exact_alarm_message).setPositiveButton(R.string.exact_alarm_open_settings,(dialog,which)->{try{startActivity(new android.content.Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}}).setNegativeButton(R.string.exact_alarm_later,null).show();});}
 @Override protected void onActivityResult(int code,int result,android.content.Intent data){super.onActivityResult(code,result,data);if(code==PICK_FILE&&fileCallback!=null){fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));fileCallback=null;}}
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){super.onRequestPermissionsResult(code,permissions,grants);notifyPermissionResult(code,permissions,grants);if(code==CAMERA_PERMISSION&&cameraRequest!=null){android.webkit.PermissionRequest request=cameraRequest;cameraRequest=null;if(grants.length>0&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED&&trusted(request.getOrigin()))request.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE});else request.deny();}}
 @Override protected void onPause(){CookieManager.getInstance().flush();if(web!=null){web.onPause();web.pauseTimers();}super.onPause();}

 // Android 13+ notification permission, asked natively on every start so it does not depend on the signed-in page.
 // Not granted: ask (the system shows its dialog). Once the system stops showing the dialog (blocked), open this
 // app's notification settings, at most once a day, so the user can turn notifications on.
 private static final int NOTIFY_PERMISSION=7003;
 private void askNotifications(){
  if(android.os.Build.VERSION.SDK_INT<33||checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)==android.content.pm.PackageManager.PERMISSION_GRANTED)return;
  android.content.SharedPreferences prefs=getSharedPreferences("gymeg_notify_prompt",MODE_PRIVATE);long now=System.currentTimeMillis();
  if(prefs.getBoolean("blocked",false)){
   if(now-prefs.getLong("settings_at",0)<86400000L)return;
   prefs.edit().putLong("settings_at",now).apply();
   try{startActivity(new android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()));}catch(RuntimeException ignored){}
   return;
  }
  if(now-prefs.getLong("asked_at",0)<21600000L)return;
  prefs.edit().putLong("asked_at",now).apply();
  requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},NOTIFY_PERMISSION);
 }
 private void notifyPermissionResult(int code,String[] permissions,int[] grants){
  if(code!=NOTIFY_PERMISSION||android.os.Build.VERSION.SDK_INT<33)return;
  android.content.SharedPreferences prefs=getSharedPreferences("gymeg_notify_prompt",MODE_PRIVATE);
  boolean granted=grants.length>0&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED;
  if(granted)prefs.edit().putBoolean("blocked",false).apply();
  else if(!shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS))prefs.edit().putBoolean("blocked",true).putLong("settings_at",System.currentTimeMillis()).apply();
 }
 @Override protected void onResume(){super.onResume();askNotifications();reloadIfBuildChanged();if(web!=null){web.resumeTimers();web.onResume();}if(android.os.Build.VERSION.SDK_INT>=android.os.Build.VERSION_CODES.S){AlarmManager am=(AlarmManager)getSystemService(ALARM_SERVICE);if(am!=null&&am.canScheduleExactAlarms())AnnouncementBridge.restoreAlarms(this);}}
 @Override protected void onDestroy(){if(web!=null){web.stopLoading();((ViewGroup)web.getParent()).removeView(web);web.destroy();}if(fileCallback!=null){fileCallback.onReceiveValue(null);fileCallback=null;}if(cameraRequest!=null){cameraRequest.deny();cameraRequest=null;}super.onDestroy();}

 // The launch gate, ported from the member shell: with the flag on, the prompt runs
 // before the page loads, so a signed-in cold start cannot reach the dashboard without
 // the fingerprint. The flag is written by the bridge on /on and /off.
 private void startGate(){
  android.content.SharedPreferences prefs=getSharedPreferences(BiometricGate.PREFS,MODE_PRIVATE);
  if(!prefs.getBoolean(BiometricGate.ENABLED,false)){loadHome();return;}
  if(!BiometricGate.deviceReady(this)){prefs.edit().putBoolean(BiometricGate.ENABLED,false).apply();loadHome();return;}
  final javax.crypto.Cipher gateCipher;
  try{gateCipher=BiometricCredential.decryptCipher(this);}
  catch(Exception e){BiometricCredential.clear(this);prefs.edit().putBoolean(BiometricGate.ENABLED,false).apply();showGateFallback();return;}
  BiometricGate.prompt(this,gateCipher,"فتح GymEG بالبصمة / Unlock GymEG","استخدام كلمة المرور / Use password",new BiometricGate.Callback(){
   @Override public void onSuccess(javax.crypto.Cipher authorised){
    // The tap has to open the sealed device token, not just report a success: that keeps the
    // launch gate on the same key-bound path as sign-in, and a revoked key lands on the PIN.
    try{BiometricCredential.open(MainActivity.this,authorised);}catch(Exception e){BiometricCredential.clear(MainActivity.this);showGateFallback();return;}
    hideGateFallback();loadHome();
   }
   @Override public void onFailure(boolean cancelled){showGateFallback();}
  });
 }
 private void showGateFallback(){
  if(splash!=null)splash.setVisibility(View.GONE);
  if(gatePanel==null&&root!=null){
   gatePanel=new LinearLayout(this);gatePanel.setOrientation(LinearLayout.VERTICAL);gatePanel.setGravity(android.view.Gravity.CENTER);gatePanel.setPadding(48,48,48,48);gatePanel.setBackgroundColor(Color.rgb(18,16,28));
   TextView title=new TextView(this);title.setText("لم يتم فتح القفل بالبصمة\nFingerprint unlock was not completed");title.setTextSize(19);title.setTextColor(Color.rgb(245,243,255));title.setGravity(android.view.Gravity.CENTER);gatePanel.addView(title);
   Button again=new Button(this);again.setText("إعادة المحاولة / Try again");again.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View v){startGate();}});gatePanel.addView(again);
   Button password=new Button(this);password.setText("الدخول بكلمة المرور / Use password");password.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View v){forgetSession();hideGateFallback();loadHome();}});gatePanel.addView(password);
   root.addView(gatePanel,new FrameLayout.LayoutParams(-1,-1));
  }
  if(gatePanel!=null)gatePanel.setVisibility(View.VISIBLE);
 }
 private void hideGateFallback(){if(gatePanel!=null)gatePanel.setVisibility(View.GONE);}
 private void forgetSession(){try{CookieManager.getInstance().setCookie("https://"+HOST,"gymos_session=; Max-Age=0; Path=/");CookieManager.getInstance().flush();}catch(RuntimeException ignored){}}

 // ---- Fingerprint sign-in (BiometricCredential + BiometricBridge) ----
 // The server issues a device token while the person is signed in; it is sealed
 // with a Keystore AES key that needs a biometric for every use, then traded for
 // a fresh staff session. The page waits on the bridge answers, so both flows run
 // on the WebView's background thread, never the UI thread, while the prompt and
 // the server round trip are in flight.
 private static final String DEVICE_ENROLL="/api/staff-device/enroll",DEVICE_SESSION="/api/staff-device/session",DEVICE_REVOKE="/api/staff-device/revoke",DEVICE_CLIENT="android-management",DEVICE_PREFS="gymeg_staff_biometric_device";
 private static final long BIOMETRIC_WAIT_MS=180000L;

 @Override public String enrollBiometric(){
  if(!BiometricGate.deviceReady(this))return "not_ready";
  if(!BiometricCredential.enrolled(this))BiometricCredential.clearKey(this);
  javax.crypto.Cipher acquired;
  try{acquired=BiometricCredential.encryptCipher();}
  catch(Exception first){
   // A key left unusable by an earlier attempt that never stored a credential must not cost
   // the person a second tap: drop it and make a fresh one inside this same attempt.
   BiometricCredential.clear(this);
   try{acquired=BiometricCredential.encryptCipher();}catch(Exception second){return "key_error";}
  }
  final javax.crypto.Cipher cipher=acquired;
  final java.util.concurrent.CountDownLatch latch=new java.util.concurrent.CountDownLatch(1);
  final String[] status={"cancelled"};
  runOnUiThread(new Runnable(){@Override public void run(){
   BiometricGate.prompt(MainActivity.this,cipher,"تأكيد البصمة / Confirm fingerprint","إلغاء / Cancel",new BiometricGate.Callback(){
    @Override public void onSuccess(javax.crypto.Cipher authorised){
     new Thread(new Runnable(){@Override public void run(){
      try{
       String[] device=enrolDevice();
       if(device==null)status[0]="enrol_failed";
       else{BiometricCredential.store(MainActivity.this,device[0],device[1],authorised);rememberDeviceId(device[2]);status[0]="enrolled";}
      }catch(Exception e){BiometricCredential.clear(MainActivity.this);status[0]="store_failed";}
      latch.countDown();
     }}).start();
    }
    @Override public void onFailure(boolean cancelled){status[0]="cancelled";latch.countDown();}
   });
  }});
  try{latch.await(BIOMETRIC_WAIT_MS,java.util.concurrent.TimeUnit.MILLISECONDS);}catch(InterruptedException e){return "cancelled";}
  return status[0];
 }

 @Override public String signInBiometric(){
  if(!BiometricCredential.enrolled(this))return "no_credential";
  final javax.crypto.Cipher cipher;
  try{cipher=BiometricCredential.decryptCipher(this);}catch(Exception e){BiometricCredential.clear(this);return "no_credential";}
  final java.util.concurrent.CountDownLatch latch=new java.util.concurrent.CountDownLatch(1);
  final String[] status={"cancelled"};
  runOnUiThread(new Runnable(){@Override public void run(){
   BiometricGate.prompt(MainActivity.this,cipher,"دخول بالبصمة / Fingerprint sign-in","استخدام كلمة المرور / Use password",new BiometricGate.Callback(){
    @Override public void onSuccess(javax.crypto.Cipher authorised){
     new Thread(new Runnable(){@Override public void run(){
      try{status[0]=exchangeDeviceToken(BiometricCredential.open(MainActivity.this,authorised));}
      catch(Exception e){BiometricCredential.clear(MainActivity.this);status[0]="no_credential";}
      latch.countDown();
     }}).start();
    }
    @Override public void onFailure(boolean cancelled){status[0]="cancelled";latch.countDown();}
   });
  }});
  try{latch.await(BIOMETRIC_WAIT_MS,java.util.concurrent.TimeUnit.MILLISECONDS);}catch(InterruptedException e){return "cancelled";}
  return status[0];
 }

 @Override public void revokeBiometric(){
  final String cookie=CookieManager.getInstance().getCookie("https://"+HOST),deviceId=storedDeviceId();
  BiometricCredential.clear(this);
  forgetDeviceId();
  if(deviceId==null)return;
  new Thread(new Runnable(){@Override public void run(){
   try{
    java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+DEVICE_REVOKE).openConnection();
    c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin","https://"+HOST);
    if(cookie!=null)c.setRequestProperty("Cookie",cookie);
    c.setDoOutput(true);c.setConnectTimeout(15000);c.setReadTimeout(15000);
    c.getOutputStream().write(("{\"deviceId\":\""+deviceId+"\"}").getBytes("UTF-8"));
    c.getResponseCode();
    c.disconnect();
   }catch(Exception ignored){}
  }}).start();
 }

 /** Registers this device while the person is signed in; returns {deviceToken,label,deviceId} or null. */
 private String[] enrolDevice(){
  try{
   java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+DEVICE_ENROLL).openConnection();
   c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin","https://"+HOST);
   String cookie=CookieManager.getInstance().getCookie("https://"+HOST);
   if(cookie!=null)c.setRequestProperty("Cookie",cookie);
   c.setDoOutput(true);c.setConnectTimeout(15000);c.setReadTimeout(15000);
   c.getOutputStream().write(("{\"client\":\""+DEVICE_CLIENT+"\"}").getBytes("UTF-8"));
   int status=c.getResponseCode();
   if(status!=200&&status!=201){c.disconnect();return null;}
   java.io.InputStream in=c.getInputStream();
   java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
   byte[] buffer=new byte[4096];int read;
   while((read=in.read(buffer))>0)out.write(buffer,0,read);
   in.close();
   c.disconnect();
   // The token is opaque: the server decides its shape, so only emptiness is checked.
   org.json.JSONObject body=new org.json.JSONObject(new String(out.toByteArray(),"UTF-8"));
   String token=body.optString("deviceToken","");
   if(token.isEmpty())return null;
   return new String[]{token,body.optString("label",""),body.optString("deviceId","")};
  }catch(Exception e){return null;}
 }

 private String exchangeDeviceToken(String token){
  try{
   java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+DEVICE_SESSION).openConnection();
   c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin","https://"+HOST);
   c.setDoOutput(true);c.setConnectTimeout(15000);c.setReadTimeout(15000);
   c.getOutputStream().write(("{\"deviceToken\":\""+token+"\"}").getBytes("UTF-8"));
   int status=c.getResponseCode();
   String set=c.getHeaderField("Set-Cookie");
   c.disconnect();
   if(status==204){
    if(set==null||!set.startsWith("gymos_session="))return "expired";
    installSessionCookie(set);
    return "signed_in";
   }
   if(status==401||status==410){BiometricCredential.clear(this);forgetDeviceId();return "expired";}
   return "cancelled";
  }catch(Exception e){return "cancelled";}
 }

 private void installSessionCookie(String cookie){
  final java.util.concurrent.CountDownLatch latch=new java.util.concurrent.CountDownLatch(1);
  CookieManager.getInstance().setCookie("https://"+HOST,cookie,new android.webkit.ValueCallback<Boolean>(){@Override public void onReceiveValue(Boolean accepted){latch.countDown();}});
  try{latch.await(10000L,java.util.concurrent.TimeUnit.MILLISECONDS);}catch(InterruptedException ignored){}
  CookieManager.getInstance().flush();
 }

 private void rememberDeviceId(String id){if(id==null||id.isEmpty())return;getSharedPreferences(DEVICE_PREFS,MODE_PRIVATE).edit().putString("device_id",id).apply();}
 private String storedDeviceId(){String id=getSharedPreferences(DEVICE_PREFS,MODE_PRIVATE).getString("device_id",null);return id==null||id.isEmpty()?null:id;}
 private void forgetDeviceId(){getSharedPreferences(DEVICE_PREFS,MODE_PRIVATE).edit().remove("device_id").apply();}
 // A returning user must land on the build the server is serving now, without a force-stop.
 // One small request on resume, compared with the build this page was loaded with: reload only
 // on a real change, never while a field is being typed into, and a network error changes nothing.
 private volatile String loadedBuild;
 private String buildQuery(){String b=loadedBuild;return b==null||b.isEmpty()?"":"?build="+android.net.Uri.encode(b);}
 private void nudgeServiceWorker(){try{web.evaluateJavascript("if(navigator.serviceWorker){navigator.serviceWorker.getRegistrations().then(function(r){for(var i=0;i<r.length;i++){r[i].update();}});}",null);}catch(Exception ignored){}}
 // The status and navigation bars follow the page's own background, so a light page in light
 // mode gets dark icons and a light bar instead of the app's dark navy. The page reports its
 // computed background through the same-origin bridge below, and reports again on a theme change.
 private WebResourceResponse applyPageTheme(Uri u){
  if(!trusted(u)||!"/__native_theme__".equals(u.getPath()))return null;
  final String c=u.getQueryParameter("c");
  if(c!=null)runOnUiThread(new Runnable(){@Override public void run(){applyChromeColor(c);}});
  return new WebResourceResponse("application/json","UTF-8",200,"OK",java.util.Collections.emptyMap(),new ByteArrayInputStream("{\"ok\":true}".getBytes()));
 }
 private void applyChromeColor(String css){
  int r,g,b;String s=css==null?"":css.trim();
  java.util.regex.Matcher m=java.util.regex.Pattern.compile("rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([0-9.]+))?").matcher(s);
  if(m.find()){
   if(m.group(4)!=null&&Float.parseFloat(m.group(4))<0.5f)return;
   r=Integer.parseInt(m.group(1));g=Integer.parseInt(m.group(2));b=Integer.parseInt(m.group(3));
  }else{
   m=java.util.regex.Pattern.compile("#([0-9a-fA-F]{6})").matcher(s);
   if(!m.find())return;
   int v=Integer.parseInt(m.group(1),16);r=(v>>16)&255;g=(v>>8)&255;b=v&255;
  }
  boolean light=(0.299*r+0.587*g+0.114*b)>140;
  getWindow().setStatusBarColor(android.graphics.Color.rgb(r,g,b));
  getWindow().setNavigationBarColor(android.graphics.Color.rgb(r,g,b));
  if(android.os.Build.VERSION.SDK_INT>=30){
   android.view.WindowInsetsController ctl=getWindow().getInsetsController();
   if(ctl!=null){int mask=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;ctl.setSystemBarsAppearance(light?mask:0,mask);}
  }else{
   int flags=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
   int cur=getWindow().getDecorView().getSystemUiVisibility();
   getWindow().getDecorView().setSystemUiVisibility(light?(cur|flags):(cur&~flags));
  }
 }
 private void applyThemeWatcher(){try{web.evaluateJavascript("(function(){if(window.__gymegChrome)return;window.__gymegChrome=1;var last='';function bg(){var c='';try{var b=document.body?getComputedStyle(document.body).backgroundColor:'';if(b&&b!=='rgba(0, 0, 0, 0)')c=b;else{var d=document.documentElement;c=d?getComputedStyle(d).backgroundColor:'';}}catch(e){}return c||'';}function report(){var c=bg();if(c&&c!==last){last=c;try{fetch('https://"+HOST+"/__native_theme__?c='+encodeURIComponent(c),{cache:'no-store'}).catch(function(){});}catch(e){}}}report();setInterval(report,1200);try{new MutationObserver(report).observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme','data-mode']});if(document.body)new MutationObserver(report).observe(document.body,{attributes:true,attributeFilter:['class','style','data-theme']});}catch(e){}})()",null);}catch(Exception ignored){}}
 private void rememberBuild(){new Thread(new Runnable(){@Override public void run(){String build=serverBuild();if(build!=null)loadedBuild=build;}}).start();}
 private String serverBuild(){
  java.net.HttpURLConnection c=null;
  try{
   c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+"/api/version").openConnection();
   c.setConnectTimeout(4000);c.setReadTimeout(4000);c.setUseCaches(false);
   if(c.getResponseCode()!=200)return null;
   java.io.InputStream in=c.getInputStream();java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
   byte[] buf=new byte[512];int n;
   while((n=in.read(buf))>0&&out.size()<4096)out.write(buf,0,n);
   in.close();
   java.util.regex.Matcher m=java.util.regex.Pattern.compile("\"build\"\\s*:\\s*\"([^\"]+)\"").matcher(new String(out.toByteArray(),"UTF-8"));
   return m.find()?m.group(1):null;
  }catch(Exception e){return null;}
  finally{if(c!=null)try{c.disconnect();}catch(Exception ignored){}}
 }
 private void reloadIfBuildChanged(){
  new Thread(new Runnable(){@Override public void run(){
   final String build=serverBuild();
   if(build==null||loadedBuild==null||build.equals(loadedBuild))return;
   runOnUiThread(new Runnable(){@Override public void run(){
    if(web==null)return;
    web.evaluateJavascript("(function(){var a=document.activeElement;return a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)?'typing':'idle';})()",new android.webkit.ValueCallback<String>(){
     @Override public void onReceiveValue(String value){
      if(value!=null&&value.contains("typing"))return;
      loadedBuild=build;web.clearCache(true);web.loadUrl(HOME+buildQuery());
     }
    });
   }});
  }}).start();
 }

}
