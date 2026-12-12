package icu.jinrou.android;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

public final class MainActivity extends Activity {
  private static final Uri HOME = Uri.parse("https://www.jinrou.icu/app/rooms");
  private WebView web;
  private View error;
  private ProgressBar loading;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    setContentView(R.layout.main);
    web = findViewById(R.id.web);
    error = findViewById(R.id.error);
    loading = findViewById(R.id.loading);
    findViewById(R.id.retry).setOnClickListener(v -> {
      if (web == null) {
        recreate();
        return;
      }
      error.setVisibility(View.GONE);
      web.setVisibility(View.VISIBLE);
      web.loadUrl(HOME.toString());
    });

    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      View root = (View) web.getParent();
      root.setOnApplyWindowInsetsListener((view, insets) -> {
        // Only the container consumes the keyboard and cutout, never both layers.
        Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
            | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
        return WindowInsets.CONSUMED;
      });
    }
    if (Build.VERSION.SDK_INT >= 33) {
      getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
          OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
    }

    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setUserAgentString(settings.getUserAgentString() + " JinrouAndroid/1");
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setWebViewClient(new SiteClient());
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onProgressChanged(WebView view, int progress) {
        loading.setProgress(progress);
        loading.setVisibility(progress < 100 ? View.VISIBLE : View.GONE);
      }
    });
    if (state == null || web.restoreState(state) == null) web.loadUrl(HOME.toString());
  }

  private void showError(String message) {
    ((TextView) findViewById(R.id.reason)).setText(message);
    loading.setVisibility(View.GONE);
    error.setVisibility(View.VISIBLE);
    if (web != null) web.setVisibility(View.INVISIBLE);
  }

  private final class SiteClient extends WebViewClient {
    @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
      if (!request.isForMainFrame()) return false;
      Uri url = request.getUrl();
      if (HOME.getScheme().equals(url.getScheme()) && HOME.getAuthority().equals(url.getAuthority())
          && url.getPath() != null && url.getPath().startsWith("/app/")) return false;
      // External pages must have a visible address bar. Never launch arbitrary intent schemes.
      if (request.hasGesture() && ("https".equals(url.getScheme()) || "http".equals(url.getScheme()))) {
        try {
          startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ex) {
          Toast.makeText(MainActivity.this, "未找到可打开链接的浏览器", Toast.LENGTH_SHORT).show();
        }
      }
      return true;
    }

    @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError failure) {
      if (request.isForMainFrame()) showError("请检查网络连接，稍后重试。");
    }

    @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
      if (request.isForMainFrame()) showError("网站返回 " + response.getStatusCode() + "，请稍后重试。");
    }

    @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
      destroyWebView();
      showError("页面已停止运行，请重新连接。");
      return true;
    }
  }

  // The website owns dialog state. Back dismisses one layer before changing rooms.
  private void handleBack() {
    if (web == null || error.isShown()) {
      finish();
      return;
    }
    web.evaluateJavascript(
        "!window.dispatchEvent(new Event('jinrou-back', {cancelable:true}))",
        handled -> {
          if (web == null || "true".equals(handled)) return;
          if (web.canGoBack()) web.goBack();
          else moveTaskToBack(true);
        });
  }

  @Override public void onBackPressed() {
    handleBack();
  }

  @Override protected void onSaveInstanceState(Bundle state) {
    super.onSaveInstanceState(state);
    if (web != null && !error.isShown()) web.saveState(state);
  }

  @Override protected void onResume() {
    super.onResume();
    if (web != null) web.onResume();
  }

  @Override protected void onPause() {
    if (web != null) web.onPause();
    super.onPause();
  }

  @Override protected void onStop() {
    super.onStop();
    CookieManager.getInstance().flush();
  }

  private void destroyWebView() {
    if (web == null) return;
    ((ViewGroup) web.getParent()).removeView(web);
    web.destroy();
    web = null;
  }

  @Override protected void onDestroy() {
    destroyWebView();
    super.onDestroy();
  }
}
