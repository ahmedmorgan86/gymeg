package com.pushtorq.members;
import android.app.Activity;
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

/** Member-only HTTPS shell. Native notifications use strict URL interception, not a JS bridge. */
public final class MainActivity extends Activity implements BiometricBridge.Flow {
 private static final String HOST=BuildConfig.WEB_HOST;
 private static final String HOME="https://"+HOST+"/member";
 private FrameLayout root; private LinearLayout gatePanel; private android.widget.ImageView splash; private WebView web; private ProgressBar progress; private LinearLayout error;
 private static boolean trusted(Uri uri){return uri!=null&&"https".equals(uri.getScheme())&&HOST.equalsIgnoreCase(uri.getHost())&&(uri.getPort()==-1||uri.getPort()==443)&&uri.getUserInfo()==null;}
 private static boolean memberPage(Uri uri){String path=uri.getPath();return trusted(uri)&&path!=null&&(path.equals("/member")||path.startsWith("/member/")||path.equals("/terms")||path.equals("/privacy"));}
 // Google sign-in runs in the system browser (Chrome cookies, not the
 // WebView's). The app sends only a SHA-256 challenge here; the matching
 // verifier stays in memory and is presented once at the handoff exchange.
 private static final String OAUTH_CLIENT="android-members";
 // singleTask delivers the App Link to THIS activity via onNewIntent, and the
 // pending verifier lives in app-private prefs: an activity recreation or
 // process death during the system-browser flow no longer loses the proof.
 // Entries are single-use and expire with the server-side flow (10 minutes).
 private static final String OAUTH_PREFS="gymeg_oauth",PENDING_VERIFIER="pending_verifier",PENDING_AT="pending_at",PENDING_CODE="pending_code",PENDING_CODE_AT="pending_code_at";
 private static final long PENDING_TTL_MS=600000L;
 private static boolean oauthStart(Uri uri){return trusted(uri)&&"/api/auth/google".equals(uri.getPath());}
 private static final String CALLBACK_PATH="/auth/mobile/callback/members";
 private static boolean handoffLink(Uri uri){return trusted(uri)&&CALLBACK_PATH.equals(uri.getPath());}
 private static String newVerifier(){byte[] b=new byte[32];new java.security.SecureRandom().nextBytes(b);return android.util.Base64.encodeToString(b,android.util.Base64.URL_SAFE|android.util.Base64.NO_WRAP|android.util.Base64.NO_PADDING);}
 private static String sha256Base64Url(String s){try{return android.util.Base64.encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8")),android.util.Base64.URL_SAFE|android.util.Base64.NO_WRAP|android.util.Base64.NO_PADDING);}catch(Exception e){return "";}}
 private void openExternal(Uri uri){if(uri==null||!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null||(uri.getPort()!=-1&&uri.getPort()!=443))return;try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,uri));}catch(Exception e){android.widget.Toast.makeText(this,"تعذر فتح الرابط / Cannot open link",android.widget.Toast.LENGTH_LONG).show();}}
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
 private boolean handleHandoffIntent(android.content.Intent intent){if(intent==null)return false;Uri uri=intent.getData();if(uri==null||!handoffLink(uri))return false;intent.setData(null);String code=uri.getQueryParameter("code");String client=uri.getQueryParameter("client");if(code==null||!code.matches("[A-Za-z0-9_-]{43}")||!OAUTH_CLIENT.equals(client)){clearPendingCode();web.loadUrl("https://"+HOST+"/member?error=google_failed");return true;}savePendingCode(code);final String verifier=readPendingVerifier();if(verifier==null){clearPendingCode();clearPendingCode();web.loadUrl("https://"+HOST+"/member?error=google_failed");return true;}if(inflightVerifier!=null||installingVerifier!=null)return true;inflightVerifier=verifier;exchange(code,verifier);return true;}
 private void exchange(final String code,final String verifier){new Thread(new Runnable(){@Override public void run(){try{java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+"/api/auth/mobile/exchange").openConnection();c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin","https://"+HOST);c.setDoOutput(true);c.setConnectTimeout(15000);c.setReadTimeout(15000);String body="{\"code\":\""+code+"\",\"verifier\":\""+verifier+"\",\"client\":\""+OAUTH_CLIENT+"\"}";c.getOutputStream().write(body.getBytes("UTF-8"));int status=c.getResponseCode();final String cookie=c.getHeaderField("Set-Cookie");c.disconnect();if(status==204&&cookie!=null&&cookie.startsWith("gymos_session=")){runOnUiThread(new Runnable(){@Override public void run(){if(!verifier.equals(inflightVerifier))return;inflightVerifier=null;if(!attemptCurrent(verifier))return;installingVerifier=verifier;CookieManager.getInstance().setCookie("https://"+HOST,cookie,new android.webkit.ValueCallback<Boolean>(){@Override public void onReceiveValue(Boolean accepted){if(!verifier.equals(installingVerifier))return;installingVerifier=null;if(Boolean.TRUE.equals(accepted)){clearPendingVerifierIfMatches(verifier);CookieManager.getInstance().flush();clearPendingCode();loadHome();}else if(attemptCurrent(verifier)){clearPendingCode();web.loadUrl("https://"+HOST+"/member?error=google_failed");}}});}});}else{runOnUiThread(new Runnable(){@Override public void run(){if(!verifier.equals(inflightVerifier))return;inflightVerifier=null;if(attemptCurrent(verifier))clearPendingCode();web.loadUrl("https://"+HOST+"/member?error=google_failed");}});}}catch(Exception e){runOnUiThread(new Runnable(){@Override public void run(){if(!verifier.equals(inflightVerifier))return;inflightVerifier=null;if(attemptCurrent(verifier))clearPendingCode();web.loadUrl("https://"+HOST+"/member?error=google_failed");}});}}}).start();}
 @Override public void onCreate(Bundle state){super.onCreate(state);if(CrashReportActivity.showIfCrashed(this))return;
  getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
  root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(18,16,28));setContentView(root);
  // The system bars are the app's frame, not the page's: the WebView itself is padded by the
  // status bar on top and the navigation bar at the bottom (gesture or three buttons), so no
  // screen can draw under either and the page never has to guess an inset. The keyboard is left
  // to SOFT_INPUT_ADJUST_RESIZE, which resizes this same frame instead of padding it twice.
  if(android.os.Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){@Override public WindowInsets onApplyWindowInsets(View v,WindowInsets insets){android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;}});}
  web=new WebView(this);root.addView(web,new FrameLayout.LayoutParams(-1,-1));
  progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);FrameLayout.LayoutParams pp=new FrameLayout.LayoutParams(-1,8);pp.gravity=android.view.Gravity.TOP;root.addView(progress,pp);progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.rgb(168,85,247)));
  splash=new android.widget.ImageView(this);splash.setImageResource(R.drawable.logo);int logoSize=(int)(128*getResources().getDisplayMetrics().density);root.addView(splash,new FrameLayout.LayoutParams(logoSize,logoSize,android.view.Gravity.CENTER));
  error=new LinearLayout(this);error.setOrientation(LinearLayout.VERTICAL);error.setGravity(android.view.Gravity.CENTER);error.setPadding(40,40,40,40);error.setBackgroundColor(Color.rgb(18,16,28));
  TextView title=new TextView(this);title.setText("تعذر الاتصال بالنادي\nCheck your internet connection");title.setTextSize(21);title.setTextColor(Color.rgb(245,243,255));title.setGravity(android.view.Gravity.CENTER);error.addView(title);
  Button retry=new Button(this);retry.setText("إعادة المحاولة / Retry");retry.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View v){if(web!=null&&web.getUrl()!=null){error.setVisibility(View.GONE);web.setVisibility(View.VISIBLE);web.reload();}else loadHome();}});error.addView(retry);error.setVisibility(View.GONE);root.addView(error,new FrameLayout.LayoutParams(-1,-1));
  WebView.setWebContentsDebuggingEnabled(false);WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setSafeBrowsingEnabled(true);settings.setSupportMultipleWindows(false);settings.setJavaScriptCanOpenWindowsAutomatically(false);settings.setMediaPlaybackRequiresUserGesture(false);settings.setCacheMode(WebSettings.LOAD_NO_CACHE);settings.setUserAgentString(settings.getUserAgentString()+" GymEGMembersAndroid/1.1.8");web.clearCache(true);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebChromeClient(new WebChromeClient(){@Override public void onProgressChanged(WebView v,int value){if(value>=100&&splash!=null)splash.setVisibility(View.GONE);progress.setProgress(value);progress.setVisibility(value<100?View.VISIBLE:View.GONE);}});
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){if(oauthStart(request.getUrl())){startOAuth(request.getUrl());return true;}if(trusted(request.getUrl())&&request.getUrl().getPath()!=null&&request.getUrl().getPath().endsWith(".apk")){android.widget.Toast.makeText(MainActivity.this,"تطبيق Android مثبت بالفعل / Android app is already installed",android.widget.Toast.LENGTH_LONG).show();return true;}return !memberPage(request.getUrl());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){Uri u=request.getUrl();WebResourceResponse theme=applyPageTheme(u);if(theme!=null)return theme;WebResourceResponse notification=NotificationBridge.intercept(MainActivity.this,u);if(notification!=null)return notification;WebResourceResponse biometric=BiometricBridge.intercept(MainActivity.this,u,MainActivity.this);if(biometric!=null)return biometric;String asset=u.toString();if(trusted(u)||asset.startsWith("blob:https://"+HOST+"/")||(asset.length()<8000000&&(asset.startsWith("data:image/png;base64,")||asset.startsWith("data:image/jpeg;base64,")||asset.startsWith("data:image/webp;base64,")||asset.startsWith("data:audio/wav;base64,")||asset.startsWith("data:audio/mpeg;base64,")||asset.startsWith("data:audio/mp3;base64,")||asset.startsWith("data:audio/ogg;base64,"))))return null;return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
   @Override public void onPageFinished(WebView v,String url){super.onPageFinished(v,url);if(splash!=null)splash.setVisibility(View.GONE);nudgeServiceWorker();applyThemeWatcher();if(url!=null&&url.startsWith(HOME)&&!hasMemberCookie()){getSharedPreferences(BiometricGate.PREFS,MODE_PRIVATE).edit().putBoolean(BiometricGate.ENABLED,false).putBoolean(BiometricGate.OFFERED,false).apply();}maybeOfferBiometric(url);}
   @Override public void onReceivedError(WebView v,WebResourceRequest request,WebResourceError e){if(request.isForMainFrame())showError();}
   @Override public void onReceivedHttpError(WebView v,WebResourceRequest request,WebResourceResponse response){if(request.isForMainFrame()&&response.getStatusCode()>=500)showError();}
   @Override public void onReceivedSslError(WebView v,SslErrorHandler handler,SslError e){handler.cancel();showError();}
   @Override public boolean onRenderProcessGone(WebView v,android.webkit.RenderProcessGoneDetail detail){((ViewGroup)v.getParent()).removeView(v);v.destroy();web=null;recreate();return true;}
  });
  // Never restore an externally supplied URL or save HTML/account data in the activity bundle.
  if(android.os.Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,new android.window.OnBackInvokedCallback(){@Override public void onBackInvoked(){handleBack();}});
  refreshFcmToken();// The fingerprint is a way in, not a lock on the way in (2026-12-19). Opening the app used to
  // stop at the gate, so a member who wanted the phone + code door had to pass a biometric they
  // may not have enrolled. The app opens on the site; the sign-in screen offers the fingerprint
  // when a credential is enrolled, and the exchange is the same one this file already performs.
  if(!handleHandoffIntent(getIntent())&&!resumePendingExchange())loadHome();rememberBuild();
 }
 private void refreshFcmToken(){try{com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token->getSharedPreferences("gymeg_fcm",MODE_PRIVATE).edit().putString("token",token).apply());}catch(Exception ignored){}}
 private void loadHome(){error.setVisibility(View.GONE);web.setVisibility(View.VISIBLE);web.loadUrl(HOME+buildQuery());}
 // ---- Opt-in fingerprint unlock (BiometricGate). Bound to the member session:
 // the flag is dropped whenever the member cookie is gone (expiry, sign-out,
 // PIN change or access revocation, all of which delete the server session).
 private boolean hasMemberCookie(){try{String c=CookieManager.getInstance().getCookie("https://"+HOST);return c!=null&&c.contains("gymos_member=");}catch(RuntimeException e){return false;}}
 private void clearMemberCookie(){try{CookieManager.getInstance().setCookie("https://"+HOST,"gymos_member=; Path=/; Max-Age=0; Secure; SameSite=Lax");CookieManager.getInstance().flush();}catch(RuntimeException ignored){}}
 private void startGate(){
  android.content.SharedPreferences prefs=getSharedPreferences(BiometricGate.PREFS,MODE_PRIVATE);
  boolean enabled=prefs.getBoolean(BiometricGate.ENABLED,false);
  // The cookie store is loaded lazily on a cold start, so its answer here is not
  // evidence that the session ended. Only a page that has actually loaded can say
  // that, and onPageFinished clears the flag then. Prompt first, load second.
  if(!enabled){loadHome();return;}
  // Through GateBridge, never directly: a class-load failure in the gate would kill the app
  // before any catch could run, and the fallback has to be reachable even then.
  if(!GateBridge.deviceReady(this)){prefs.edit().putBoolean(BiometricGate.ENABLED,false).apply();loadHome();return;}
  GateBridge.unlock(this,"فتح GymEG بالبصمة / Unlock GymEG","استخدام رقم الموبايل / Use phone + PIN",new GateBridge.Host(){
   @Override public void onUnlocked(){hideGateFallback();loadHome();}
   @Override public void onFallback(){showGateFallback();}
  });
 }
 private void showGateFallback(){
  if(splash!=null)splash.setVisibility(View.GONE);
  if(gatePanel==null){
   gatePanel=new LinearLayout(this);gatePanel.setOrientation(LinearLayout.VERTICAL);gatePanel.setGravity(android.view.Gravity.CENTER);gatePanel.setPadding(48,48,48,48);gatePanel.setBackgroundColor(Color.rgb(18,16,28));
   TextView title=new TextView(this);title.setText("لم يتم فتح القفل بالبصمة\nFingerprint unlock was not completed");title.setTextSize(19);title.setTextColor(Color.rgb(245,243,255));title.setGravity(android.view.Gravity.CENTER);gatePanel.addView(title);
   Button again=new Button(this);again.setText("إعادة المحاولة / Try again");again.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View v){startGate();}});gatePanel.addView(again);
   Button phone=new Button(this);phone.setText("الدخول برقم الموبايل / Use phone + PIN");phone.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View v){clearMemberCookie();hideGateFallback();loadHome();}});gatePanel.addView(phone);
   root.addView(gatePanel,new FrameLayout.LayoutParams(-1,-1));
  }
  gatePanel.setVisibility(View.VISIBLE);
 }
 private void hideGateFallback(){if(gatePanel!=null)gatePanel.setVisibility(View.GONE);}
 private void maybeOfferBiometric(String url){
  if(url==null||!url.startsWith(HOME))return;
  android.content.SharedPreferences prefs=getSharedPreferences(BiometricGate.PREFS,MODE_PRIVATE);
  if(prefs.getBoolean(BiometricGate.OFFERED,false)||!hasMemberCookie()||!BiometricGate.deviceReady(this))return;
  prefs.edit().putBoolean(BiometricGate.OFFERED,true).apply();
  new android.app.AlertDialog.Builder(this)
   .setTitle("فتح التطبيق بالبصمة / Fingerprint unlock")
   .setMessage("افتح التطبيق ببصمتك في المرة القادمة بدل كتابة رقمك السري.\nNext time, unlock the app with your fingerprint instead of typing your PIN.")
   .setPositiveButton("تفعيل / Enable",new android.content.DialogInterface.OnClickListener(){@Override public void onClick(android.content.DialogInterface d,int w){BiometricGate.prompt(MainActivity.this,"تأكيد البصمة / Confirm fingerprint","إلغاء / Cancel",new BiometricGate.Callback(){
    @Override public void onSuccess(){getSharedPreferences(BiometricGate.PREFS,MODE_PRIVATE).edit().putBoolean(BiometricGate.ENABLED,true).apply();android.widget.Toast.makeText(MainActivity.this,"تم تفعيل البصمة / Fingerprint unlock enabled",android.widget.Toast.LENGTH_LONG).show();}
    @Override public void onFailure(boolean cancelled){getSharedPreferences(BiometricGate.PREFS,MODE_PRIVATE).edit().putBoolean(BiometricGate.ENABLED,false).apply();}
   });}})
   .setNegativeButton("لاحقًا / Not now",null)
   .show();
 }
 // ---- Fingerprint sign-in (BiometricCredential): the server issues a device token
 // once, right after a phone+PIN sign-in; it is sealed with an Android Keystore AES
 // key that needs a biometric for every use, then traded back for a member session.
 // The page waits on the bridge answers, so both flows block the WebView's background
 // thread while the prompt and the server round trip run - never the UI thread.
 private static final String DEVICE_ENROLL="/api/member-device/enroll",DEVICE_SESSION="/api/member-device/session",DEVICE_REVOKE="/api/member-device/revoke";
 private static final long BIOMETRIC_WAIT_MS=180000L;

 @Override public String enrollBiometric(){
  if(!hasMemberCookie()||!BiometricGate.deviceReady(this))return "not_ready";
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
    @Override public void onSuccess(){
     new Thread(new Runnable(){@Override public void run(){
      try{
       String[] device=enrolDevice();
       if(device==null)status[0]="enrol_failed";
       else{BiometricCredential.store(MainActivity.this,device[0],device[1],cipher);status[0]="enrolled";}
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
  // A key that cannot be opened right now is not a key that is gone. This used to delete the
  // credential on the first exception, so one bad moment (a lock screen that changed, a Keystore
  // hiccup after signing out) turned the fingerprint off for good and every later tap read
  // "no_credential". The credential stays; the next PIN sign-in re-enrols it, and the server is
  // still the only thing that can say it is really gone.
  try{cipher=BiometricCredential.decryptCipher(this);}catch(Exception e){return "key_error";}
  final java.util.concurrent.CountDownLatch latch=new java.util.concurrent.CountDownLatch(1);
  final String[] status={"cancelled"};
  runOnUiThread(new Runnable(){@Override public void run(){
   BiometricGate.prompt(MainActivity.this,cipher,"دخول بالبصمة / Fingerprint sign-in","استخدام رقم الموبايل / Use phone + PIN",new BiometricGate.Callback(){
    @Override public void onSuccess(){
     new Thread(new Runnable(){@Override public void run(){
      try{status[0]=exchangeDeviceToken(BiometricCredential.open(MainActivity.this,cipher));}
      catch(Exception e){status[0]="key_error";}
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
  final String cookie=CookieManager.getInstance().getCookie("https://"+HOST);
  BiometricCredential.clear(this);
  new Thread(new Runnable(){@Override public void run(){
   try{
    java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+DEVICE_REVOKE).openConnection();
    c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin","https://"+HOST);
    if(cookie!=null)c.setRequestProperty("Cookie",cookie);
    c.setDoOutput(true);c.setConnectTimeout(15000);c.setReadTimeout(15000);
    c.getOutputStream().write("{}".getBytes("UTF-8"));
    c.getResponseCode();
    c.disconnect();
   }catch(Exception ignored){}
  }}).start();
 }

 /** Registers this device while the member is signed in; returns {deviceToken,memberName} or null. */
 private String[] enrolDevice(){
  try{
   java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://"+HOST+DEVICE_ENROLL).openConnection();
   c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin","https://"+HOST);
   String cookie=CookieManager.getInstance().getCookie("https://"+HOST);
   if(cookie!=null)c.setRequestProperty("Cookie",cookie);
   c.setDoOutput(true);c.setConnectTimeout(15000);c.setReadTimeout(15000);
   c.getOutputStream().write("{}".getBytes("UTF-8"));
   int status=c.getResponseCode();
   if(status!=200&&status!=201){c.disconnect();return null;}
   java.io.InputStream in=c.getInputStream();
   java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
   byte[] buffer=new byte[4096];int read;
   while((read=in.read(buffer))>0)out.write(buffer,0,read);
   in.close();
   c.disconnect();
   // The token is opaque: the server decides its shape (hex today), so only emptiness is checked.
   org.json.JSONObject body=new org.json.JSONObject(new String(out.toByteArray(),"UTF-8"));
   String token=body.optString("deviceToken","");
   if(token.isEmpty())return null;
   return new String[]{token,body.optString("memberName","")};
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
    if(set==null||!set.startsWith("gymos_member="))return "expired";
    installMemberCookie(set);
    return "signed_in";
   }
   if(status==401||status==410){BiometricCredential.clear(this);return "expired";}
   return "cancelled";
  }catch(Exception e){return "cancelled";}
 }

 private void installMemberCookie(String cookie){
  final java.util.concurrent.CountDownLatch latch=new java.util.concurrent.CountDownLatch(1);
  CookieManager.getInstance().setCookie("https://"+HOST,cookie,new android.webkit.ValueCallback<Boolean>(){@Override public void onReceiveValue(Boolean accepted){latch.countDown();}});
  try{latch.await(10000L,java.util.concurrent.TimeUnit.MILLISECONDS);}catch(InterruptedException ignored){}
  CookieManager.getInstance().flush();
 }

 @Override protected void onNewIntent(android.content.Intent intent){super.onNewIntent(intent);setIntent(intent);if(intent==null)return;if(handleHandoffIntent(intent))return;if("com.pushtorq.members.OPEN_FCM".equals(intent.getAction()))loadHome();}
 private void showError(){if(splash!=null)splash.setVisibility(View.GONE);runOnUiThread(new Runnable(){@Override public void run(){progress.setVisibility(View.GONE);web.setVisibility(View.GONE);error.setVisibility(View.VISIBLE);}});}
 private void handleBack(){if(web!=null){web.evaluateJavascript("(function(){var b=document.querySelector('.modal-backdrop button[aria-label], .mobile-overlay');if(b){b.click();return true;}return false;})()",val->{if(!"true".equals(val)){if(web.canGoBack())web.goBack();else finish();}});}else finish();}
 @Override public void onBackPressed(){handleBack();}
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
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){super.onRequestPermissionsResult(code,permissions,grants);notifyPermissionResult(code,permissions,grants);}
 @Override protected void onResume(){super.onResume();askNotifications();reloadIfBuildChanged();if(web!=null){web.resumeTimers();web.onResume();}}
 @Override protected void onDestroy(){if(web!=null){web.stopLoading();((ViewGroup)web.getParent()).removeView(web);web.destroy();}super.onDestroy();}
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
