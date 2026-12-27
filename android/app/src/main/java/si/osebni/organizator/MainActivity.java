package si.osebni.organizator;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Ovoj za spletno aplikacijo: Google prijava, opomniki, datoteke, narekovanje in deljenje. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    private static final int AUTH = 1, SAVE = 2, PICK = 3, SPEECH = 4, NOTIF = 5, PERM = 6;
    private final java.util.concurrent.ExecutorService io = java.util.concurrent.Executors.newSingleThreadExecutor();
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private String authId, saveId, saveText, speechId, notifId, permId;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        WebViewAssetLoader.AssetsPathHandler assets = new WebViewAssetLoader.AssetsPathHandler(this);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder().setDomain(HOST).addPathHandler("/", p -> assets.handle("www/" + (p.isEmpty() ? "index.html" : p))).build();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return loader.shouldInterceptRequest(r.getUrl()); }
            /** Sistem je ustavil prikaz strani (npr. malo pomnilnika): znova ga ustvari, namesto da se aplikacija zapre. Podatki so že shranjeni. */
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
                if (v == web && !isFinishing()) { ((android.view.ViewGroup) v.getParent()).removeView(v); v.destroy(); web = null; setIntent(new Intent(Intent.ACTION_MAIN)); recreate(); }
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost()) && "https".equals(r.getUrl().getScheme())) return false;
                external(r.getUrl());
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                if (!start(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK)) { picker = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "OrgAndroid");
        String q = state == null ? query(getIntent()) : "";
        web.loadUrl(HOME + q);
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); String q = query(i); if (!q.isEmpty() && web != null) web.loadUrl(HOME + q); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { io.shutdown(); if (web != null) web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() {
        if (web == null) return;
        web.evaluateJavascript("window.orgBack&&orgBack()", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    private static String query(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return "";
        Uri.Builder b = new Uri.Builder();
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            String title = i.getStringExtra(Intent.EXTRA_SUBJECT);
            if (title != null) b.appendQueryParameter("title", title);
            if (t != null) b.appendQueryParameter("text", t.toString());
        } else if (i.getStringExtra("add") != null) b.appendQueryParameter("add", i.getStringExtra("add"));
        String q = b.build().toString();
        return q;
    }

    private void external(Uri u) {
        String s = String.valueOf(u.getScheme());
        if (!s.matches("https?|mailto|tel")) return;
        try { startActivity(new Intent("tel".equals(s) ? Intent.ACTION_DIAL : "mailto".equals(s) ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW, u)); }
        catch (ActivityNotFoundException e) { android.widget.Toast.makeText(this, "Ni aplikacije za to povezavo.", android.widget.Toast.LENGTH_SHORT).show(); }
    }
    private boolean start(Intent i, int code) { try { startActivityForResult(i, code); return true; } catch (ActivityNotFoundException e) { return false; } }

    private void reply(String id, String error, Object value) {
        if (id == null) return;
        String v = value == null ? "null" : value instanceof String ? JSONObject.quote((String) value) : value.toString();
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("orgReply(" + JSONObject.quote(id) + "," + (error == null ? "null" : JSONObject.quote(error)) + "," + v + ")", null); });
    }

    /* ---------- Google ---------- */
    private void authorize(String id, JSONObject a) throws JSONException {
        List<Scope> scopes = new ArrayList<>();
        JSONArray l = a.getJSONArray("scopes");
        for (int k = 0; k < l.length(); k++) scopes.add(new Scope(l.getString(k)));
        boolean ask = a.optBoolean("ask");
        Identity.getAuthorizationClient(this).authorize(AuthorizationRequest.builder().setRequestedScopes(scopes).build())
            .addOnSuccessListener(this, r -> {
                if (!r.hasResolution()) { token(id, r); return; }
                if (!ask) { reply(id, "needs_login", null); return; }
                if (authId != null) reply(authId, "cancelled", null);
                authId = id;
                try { startIntentSenderForResult(r.getPendingIntent().getIntentSender(), AUTH, null, 0, 0, 0); }
                catch (IntentSender.SendIntentException e) { authId = null; reply(id, "failed", null); }
            })
            .addOnFailureListener(this, e -> reply(id, code(e), null));
    }
    private static String code(Exception e) { return e instanceof ApiException ? "code:" + ((ApiException) e).getStatusCode() : "failed"; }
    private void token(String id, AuthorizationResult r) {
        if (r.getAccessToken() == null) { reply(id, "failed", null); return; }
        try { reply(id, null, new JSONObject().put("token", r.getAccessToken()).put("scope", String.join(" ", r.getGrantedScopes()))); } catch (JSONException e) { reply(id, "failed", null); }
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        super.onActivityResult(req, res, d);
        if (req == PICK && picker != null) { picker.onReceiveValue(res == RESULT_OK && d != null && d.getData() != null ? new Uri[] { d.getData() } : null); picker = null; }
        if (req == AUTH) {
            String id = authId; authId = null;
            try { token(id, Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(d)); } catch (ApiException e) { reply(id, code(e), null); }
        }
        if (req == SAVE) {
            String id = saveId, text = saveText; saveId = saveText = null;
            if (res != RESULT_OK || d == null || d.getData() == null || text == null) { reply(id, "cancelled", null); return; }
            try (OutputStream o = getContentResolver().openOutputStream(d.getData(), "wt")) { o.write(text.getBytes(StandardCharsets.UTF_8)); reply(id, null, true); } catch (Exception e) { reply(id, "failed", null); }
        }
        if (req == SPEECH) {
            ArrayList<String> t = d == null ? null : d.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            reply(speechId, null, t == null || t.isEmpty() ? "" : t.get(0)); speechId = null;
        }
    }
    @Override public void onRequestPermissionsResult(int req, String[] p, int[] r) { if (req == NOTIF) { reply(notifId, null, true); notifId = null; } if (req == PERM) { boolean ok = r.length > 0; for (int x : r) ok &= x == PackageManager.PERMISSION_GRANTED; reply(permId, null, ok); permId = null; } }

    private String sha1() {
        try {
            Signature[] g = Build.VERSION.SDK_INT >= 28
                ? getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES).signingInfo.getApkContentsSigners()
                : getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES).signatures;
            StringBuilder b = new StringBuilder();
            for (byte x : MessageDigest.getInstance("SHA-1").digest(g[0].toByteArray())) b.append(b.length() > 0 ? ":" : "").append(String.format("%02X", x));
            return b.toString();
        } catch (Exception e) { return ""; }
    }

    /** Dosegljivo samo priloženi strani: tuje strani se vedno odprejo v brskalniku. */
    private class Bridge {
        @JavascriptInterface public String info() {
            boolean on = getSystemService(NotificationManager.class).areNotificationsEnabled(), asked = getSharedPreferences("app", 0).getBoolean("asked", false);
            try { return new JSONObject().put("pkg", getPackageName()).put("sha1", sha1()).put("notif", on ? "granted" : asked || Build.VERSION.SDK_INT < 33 ? "denied" : "default").toString(); } catch (JSONException e) { return "{}"; }
        }
        @JavascriptInterface public void call(String id, String type, String json) { runOnUiThread(() -> { try { run(id, type, new JSONObject(json)); } catch (Exception e) { reply(id, "failed", null); } }); }
    }
    private void run(String id, String type, JSONObject a) throws Exception {
        switch (type) {
            case "authorize": authorize(id, a); break;
            case "clearToken": Identity.getAuthorizationClient(this).clearToken(ClearTokenRequest.builder().setToken(a.getString("token")).build()).addOnCompleteListener(t -> reply(id, null, true)); break;
            case "remind": Reminders.replace(getApplicationContext(), a.getString("list")); reply(id, null, true); break;
            case "open": external(Uri.parse(a.getString("url"))); reply(id, null, true); break;
            case "copy": getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Organizator", a.getString("text"))); reply(id, null, true); break;
            case "save":
                saveId = id; saveText = a.getString("text");
                if (!start(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(a.getString("mime")).putExtra(Intent.EXTRA_TITLE, a.getString("name")), SAVE)) { saveId = saveText = null; reply(id, "failed", null); }
                break;
            case "speech":
                speechId = id;
                if (!start(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "sl-SI"), SPEECH)) { speechId = null; reply(id, "failed", null); }
                break;
            case "notif":
                getSharedPreferences("app", 0).edit().putBoolean("asked", true).apply();
                if (Build.VERSION.SDK_INT < 33) { reply(id, null, true); break; }
                notifId = id; requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIF); break;
            case "perm": {
                JSONArray l = a.getJSONArray("perms");
                String[] p = new String[l.length()];
                boolean all = true;
                for (int k = 0; k < p.length; k++) { p[k] = "android.permission." + l.getString(k); all &= checkSelfPermission(p[k]) == PackageManager.PERMISSION_GRANTED; }
                if (all || !a.optBoolean("ask")) { reply(id, null, all); break; }
                if (permId != null) reply(permId, null, false);
                permId = id; requestPermissions(p, PERM); break;
            }
            case "place": Device.place(this, io, (e, v) -> reply(id, e, v)); break;
            case "calendar": case "eventSave": case "eventDelete": case "contacts":
                io.execute(() -> { try { reply(id, null, Device.run(getApplicationContext(), type, a)); } catch (SecurityException e) { reply(id, "denied", null); } catch (UnsupportedOperationException e) { reply(id, "unsynced", null); } catch (Exception e) { reply(id, "failed", null); } });
                break;
            default: reply(id, "failed", null);
        }
    }
}
