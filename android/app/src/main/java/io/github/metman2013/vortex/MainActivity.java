package io.github.metman2013.vortex;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;

/**
 * Vortex for Android: shows a Vortex dashboard full screen.
 *
 * The site address is built in (BuildConfig.VORTEX_URL) and can be changed
 * from the app: long-press the icon -> "Change site address", or from the
 * dialog shown when the site can't be reached.
 */
public class MainActivity extends Activity {
    static final String ACTION_CHANGE_URL = "io.github.metman2013.vortex.CHANGE_URL";
    private static final String PREFS = "vortex";
    private static final String KEY_URL = "url";
    private static final int BG = Color.parseColor("#0a1020");

    private WebView web;
    private AlertDialog dialog;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        // Draw edge-to-edge on every Android version (15+ always does) and pad
        // the page ourselves, so the result is the same everywhere.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        // Keep the page clear of the status bar, navigation bar and camera cutout.
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int l, t, r, b;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                l = i.left; t = i.top; r = i.right; b = i.bottom;
            } else {
                l = insets.getSystemWindowInsetLeft(); t = insets.getSystemWindowInsetTop();
                r = insets.getSystemWindowInsetRight(); b = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(l, t, r, b);
            return insets;
        });

        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " VortexAndroid/" + BuildConfig.VERSION_NAME);
        web.setWebViewClient(new Client());
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        if (state != null) {
            web.restoreState(state);
        } else if (ACTION_CHANGE_URL.equals(getIntent().getAction()) || siteUrl().isEmpty()) {
            askForUrl(siteUrl().isEmpty());
        } else {
            web.loadUrl(siteUrl());
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (ACTION_CHANGE_URL.equals(intent.getAction())) askForUrl(false);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (dialog != null) dialog.dismiss();
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private String siteUrl() {
        return prefs().getString(KEY_URL, BuildConfig.VORTEX_URL).trim();
    }

    private static String normalise(String url) {
        url = url.trim();
        if (url.isEmpty()) return url;
        if (!url.matches("(?i)^https?://.*")) url = "https://" + url;
        Uri u = Uri.parse(url);
        if (u.getHost() == null || u.getHost().isEmpty()) return "";
        return u.getPath() == null || u.getPath().isEmpty() ? url + "/" : url;
    }

    private void askForUrl(boolean firstRun) {
        if (dialog != null && dialog.isShowing()) return;
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        input.setHint("vortex.example.com");
        input.setText(siteUrl());
        FrameLayout box = new FrameLayout(this);
        int pad = (int) (20 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad / 2, pad, 0);
        box.addView(input);

        AlertDialog.Builder b = new AlertDialog.Builder(this)
                .setTitle(R.string.address_title)
                .setMessage(R.string.address_message)
                .setView(box)
                .setPositiveButton(R.string.open, (d, w) -> {
                    String url = normalise(input.getText().toString());
                    if (url.isEmpty()) { askForUrl(firstRun); return; }
                    prefs().edit().putString(KEY_URL, url).apply();
                    web.clearHistory();
                    web.loadUrl(url);
                });
        if (!BuildConfig.VORTEX_URL.isEmpty()) {
            b.setNeutralButton(R.string.reset, (d, w) -> {
                prefs().edit().remove(KEY_URL).apply();
                web.loadUrl(BuildConfig.VORTEX_URL);
            });
        }
        if (firstRun) b.setCancelable(false);
        else b.setNegativeButton(android.R.string.cancel, null);
        dialog = b.show();
    }

    private void showError(String detail) {
        if (isFinishing() || (dialog != null && dialog.isShowing())) return;
        dialog = new AlertDialog.Builder(this)
                .setTitle(R.string.error_title)
                .setMessage(getString(R.string.error_message, siteUrl(), detail))
                .setPositiveButton(R.string.retry, (d, w) -> web.reload())
                .setNeutralButton(R.string.change_address, (d, w) -> askForUrl(false))
                .show();
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            Uri site = Uri.parse(siteUrl());
            String scheme = u.getScheme() == null ? "" : u.getScheme();
            String host = u.getHost() == null ? "" : u.getHost();
            String current = view.getUrl() == null ? "" : String.valueOf(Uri.parse(view.getUrl()).getHost());
            // Stay in the app for the site itself, including redirects
            // (e.g. owner.github.io -> a custom domain).
            boolean sameSite = scheme.startsWith("http")
                    && (req.isRedirect() || host.equalsIgnoreCase(site.getHost()) || host.equalsIgnoreCase(current));
            if (sameSite) return false;
            // Links to other sites (radar credits, NWS, etc.) open in the browser.
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (ActivityNotFoundException ignored) {
                // nothing can open it
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (req.isForMainFrame()) showError(String.valueOf(err.getDescription()));
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest req, android.webkit.WebResourceResponse res) {
            if (req.isForMainFrame() && res.getStatusCode() >= 400) showError("HTTP " + res.getStatusCode());
        }
    }
}
