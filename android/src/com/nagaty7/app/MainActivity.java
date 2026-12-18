package com.nagaty7.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends Activity {
  static final String REMOTE = "https://hamlagaa.web.app/";
  static final String LOCAL = "https://nagaty.local/";
  static final String TRUSTED_HOST = "hamlagaa.web.app";
  static final int REQ_MIC = 1;
  static final int REQ_FILE = 2;
  private WebView web;
  private boolean offlineTried = false;
  private PermissionRequest pending = null;
  private ValueCallback<Uri[]> fileCallback = null;

  // أندرويد بيرجّع الـorigin من غير المسار (scheme + host + port بس)،
  // فالمقارنة لازم تكون على التلاتة دول بالظبط، والمسار لازم يكون فاضي.
  static boolean isTrustedOrigin(String scheme, String host, int port, String path) {
    if (scheme == null || host == null) return false;
    if (!"https".equalsIgnoreCase(scheme)) return false;
    if (!TRUSTED_HOST.equalsIgnoreCase(host)) return false;
    if (port != -1) return false;
    if (path == null) return true;
    return path.length() == 0 || "/".equals(path);
  }

  static boolean isTrustedOrigin(Uri o) {
    if (o == null) return false;
    return isTrustedOrigin(o.getScheme(), o.getHost(), o.getPort(), o.getPath());
  }

  // المايك والكاميرا بس. أي resource تاني في الطلب => رفض الطلب كله (null).
  static String[] allowedResources(String[] requested) {
    if (requested == null || requested.length == 0) return null;
    java.util.List<String> give = new java.util.ArrayList<String>();
    for (String one : requested) {
      if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(one)) give.add(one);
      else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(one)) give.add(one);
      else return null;
    }
    return give.isEmpty() ? null : give.toArray(new String[0]);
  }

  /* ---------- صوت المكالمة ----------
     الـWebView مش بيحطّ الأندرويد في وضع المكالمة، فالصوت بيفضل على مسار
     الميديا العادي وساعات يطلع صامت أو من السماعة الغلط. الدالة دي بتظبط
     AudioManager (MODE_IN_COMMUNICATION + سبيكر + فوكس) وقت المكالمة بس. */
  private AudioManager audioMgr() { return (AudioManager) getSystemService(Context.AUDIO_SERVICE); }

  private Object focusReq = null;

  private void callAudioStart() {
    AudioManager a = audioMgr();
    if (a == null) return;
    try {
      if (Build.VERSION.SDK_INT >= 26) {
        AudioAttributes attrs = new AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build();
        AudioFocusRequest fr = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(attrs)
          .setAcceptsDelayedFocusGain(false)
          .build();
        focusReq = fr;
        a.requestAudioFocus(fr);
      } else {
        a.requestAudioFocus(null, AudioManager.STREAM_VOICE_CALL, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
      }
      a.setMode(AudioManager.MODE_IN_COMMUNICATION);
      a.setSpeakerphoneOn(true);
      a.setMicrophoneMute(false);
    } catch (Throwable t) { }
  }

  private void callAudioStop() {
    AudioManager a = audioMgr();
    if (a == null) return;
    try {
      if (Build.VERSION.SDK_INT >= 26 && focusReq instanceof AudioFocusRequest) {
        a.abandonAudioFocusRequest((AudioFocusRequest) focusReq);
      } else {
        a.abandonAudioFocus(null);
      }
      a.setSpeakerphoneOn(false);
      a.setMode(AudioManager.MODE_NORMAL);
    } catch (Throwable t) { }
    focusReq = null;
  }

  public class CallAudio {
    @JavascriptInterface
    public void start() {
      runOnUiThread(new Runnable() { public void run() { callAudioStart(); } });
    }
    @JavascriptInterface
    public void stop() {
      runOnUiThread(new Runnable() { public void run() { callAudioStop(); } });
    }
    // زرار السبيكر: on = السماعة الخارجية، off = سماعة الأذن
    @JavascriptInterface
    public void speaker(final boolean on) {
      runOnUiThread(new Runnable() { public void run() {
        AudioManager a = audioMgr();
        if (a == null) return;
        try { a.setSpeakerphoneOn(on); } catch (Throwable t) { }
      } });
    }
  }

  private void handlePermissionRequest(PermissionRequest r) {
    if (r == null) return;
    if (!isTrustedOrigin(r.getOrigin())) { r.deny(); return; }
    String[] allowed = allowedResources(r.getResources());
    if (allowed == null) { r.deny(); return; }
    boolean wantsAudio = false;
    boolean wantsVideo = false;
    for (String one : allowed) {
      if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(one)) wantsAudio = true;
      else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(one)) wantsVideo = true;
    }
    java.util.List<String> need = new java.util.ArrayList<String>();
    if (wantsAudio && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
      need.add(Manifest.permission.RECORD_AUDIO);
    if (wantsVideo && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
      need.add(Manifest.permission.CAMERA);
    if (need.isEmpty()) { r.grant(allowed); return; }
    // لو فيه طلب قديم لسه معلّق، اقفله الأول عشان مايفضلش واقف للأبد
    if (pending != null && pending != r) {
      try { pending.deny(); } catch (Throwable ignored) { }
    }
    pending = r;
    requestPermissions(need.toArray(new String[0]), REQ_MIC);
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
    super.onRequestPermissionsResult(code, perms, res);
    if (code != REQ_MIC) return;
    PermissionRequest p = pending;
    pending = null;
    if (p == null) return;
    try {
      boolean ok = res != null && res.length > 0;
      if (ok) for (int one : res) if (one != PackageManager.PERMISSION_GRANTED) ok = false;
      if (ok) {
        String[] allowed = allowedResources(p.getResources());
        if (allowed != null) p.grant(allowed);
        else p.deny();
      } else {
        p.deny();
      }
    } catch (Throwable t) {
      try { p.deny(); } catch (Throwable ignored) { }
    }
  }

  private static String mime(String path) {
    String p = path.toLowerCase();
    if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
    if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
    if (p.endsWith(".css")) return "text/css";
    if (p.endsWith(".json")) return "application/json";
    if (p.endsWith(".webmanifest")) return "application/manifest+json";
    if (p.endsWith(".png")) return "image/png";
    if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
    if (p.endsWith(".svg")) return "image/svg+xml";
    if (p.endsWith(".ico")) return "image/x-icon";
    if (p.endsWith(".woff2")) return "font/woff2";
    return "application/octet-stream";
  }

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(true);
    s.setAllowContentAccess(true);
    s.setCacheMode(WebSettings.LOAD_DEFAULT);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
    web.setWebChromeClient(new WebChromeClient() {
      // من غير الدالة دي أي <input type=file> في الويب فيو بيفضل ساكت تمامًا
      @Override
      public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
        if (fileCallback != null) { try { fileCallback.onReceiveValue(null); } catch (Throwable ignored) { } }
        fileCallback = cb;
        try {
          Intent i = params.createIntent();
          i.addCategory(Intent.CATEGORY_OPENABLE);
          startActivityForResult(i, REQ_FILE);
          return true;
        } catch (Throwable t) {
          fileCallback = null;
          return false;
        }
      }

      @Override
      public void onPermissionRequest(final PermissionRequest r) {
        runOnUiThread(new Runnable() {
          public void run() {
            try {
              handlePermissionRequest(r);
            } catch (Throwable t) {
              // أي خطأ غير متوقع => رفض الطلب بدل ما التطبيق يقع
              try { r.deny(); } catch (Throwable ignored) { }
            }
          }
        });
      }
    });
    web.addJavascriptInterface(new CallAudio(), "AndroidCallAudio");
    web.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
        String url = req.getUrl() == null ? "" : req.getUrl().toString();
        if (!url.startsWith(LOCAL)) return null;
        String path = url.substring(LOCAL.length());
        int cut = path.indexOf('?');
        if (cut >= 0) path = path.substring(0, cut);
        cut = path.indexOf('#');
        if (cut >= 0) path = path.substring(0, cut);
        if (path.length() == 0 || path.endsWith("/")) path = path + "index.html";
        try {
          InputStream in = getAssets().open("www/" + path);
          return new WebResourceResponse(mime(path), "utf-8", in);
        } catch (IOException e) {
          return null;
        }
      }

      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
        Uri u = req.getUrl();
        if (u == null) return false;
        String url = u.toString();
        if (url.startsWith(LOCAL)) return false;
        if (TRUSTED_HOST.equals(u.getHost())) return false;
        try {
          startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception ignored) { }
        return true;
      }

      @Override
      public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError e) {
        if (!offlineTried && req != null && req.isForMainFrame()) {
          offlineTried = true;
          v.loadUrl(LOCAL + "index.html");
        }
      }
    });
    FrameLayout root = new FrameLayout(this);
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    setContentView(root);
    web.loadUrl(REMOTE);
  }

  @Override
  protected void onActivityResult(int req, int res, Intent data) {
    if (req == REQ_FILE) {
      ValueCallback<Uri[]> cb = fileCallback;
      fileCallback = null;
      if (cb == null) return;
      Uri[] out = null;
      if (res == Activity.RESULT_OK) {
        if (data == null || data.getData() == null) {
          if (data != null && data.getClipData() != null) {
            ClipData cd = data.getClipData();
            out = new Uri[cd.getItemCount()];
            for (int i = 0; i < cd.getItemCount(); i++) out[i] = cd.getItemAt(i).getUri();
          }
        } else {
          out = new Uri[] { data.getData() };
        }
      }
      try { cb.onReceiveValue(out); } catch (Throwable ignored) { }
      return;
    }
    super.onActivityResult(req, res, data);
  }

  @Override
  protected void onDestroy() {
    callAudioStop();
    if (web != null) { try { web.destroy(); } catch (Throwable ignored) { } web = null; }
    super.onDestroy();
  }

  @Override
  protected void onPause() {
    callAudioStop();
    super.onPause();
  }

  @Override
  public boolean onKeyDown(int k, KeyEvent e) {
    if (k == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) { web.goBack(); return true; }
    return super.onKeyDown(k, e);
  }
}
