package app.zhiyin.campus;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.View;
import android.view.WindowInsets;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.Locale;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String RESET_SESSION = "window.zhiyinReset && window.zhiyinReset()";
    private static final int PAPER = 0xFFFAF7EF;
    private static final int REQUEST_EXPORT_CONFIG = 5001;
    private static final int REQUEST_IMPORT_CONFIG = 5002;
    private static final int MAX_CONFIG_BYTES = 131072;

    private WebView web;
    private TextToSpeech textToSpeech;
    private volatile String ttsStatus = "loading";
    private String pendingExportConfig;
    private boolean resumed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(PAPER);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets padding = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(padding.left, padding.top, padding.right, padding.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        web = new WebView(this);
        web.setBackgroundColor(PAPER);
        web.setSaveEnabled(false);
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        web.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        web.addJavascriptInterface(new TtsBridge(), "ZhiyinTts");
        web.addJavascriptInterface(new ConfigBridge(), "ZhiyinConfig");
        web.setWebViewClient(new LocalContent());
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        initializeTextToSpeech();
        web.loadUrl("https://" + ASSET_HOST + "/index.html");
    }

    private void initializeTextToSpeech() {
        textToSpeech = new TextToSpeech(this, status -> {
            if (isFinishing() || isDestroyed()) return;
            if (status != TextToSpeech.SUCCESS) {
                setTtsStatus("error");
                return;
            }

            Voice chineseVoice = findVoiceForMode("female");
            boolean voiceSelected = chineseVoice != null
                    && textToSpeech.setVoice(chineseVoice) == TextToSpeech.SUCCESS;
            if (!voiceSelected) {
                int languageResult = textToSpeech.setLanguage(Locale.SIMPLIFIED_CHINESE);
                if (languageResult == TextToSpeech.LANG_MISSING_DATA
                        || languageResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                    setTtsStatus("voice-missing");
                    return;
                }
            }

            textToSpeech.setSpeechRate(0.95f);
            textToSpeech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                    notifyTtsState("started", utteranceId);
                }

                @Override
                public void onDone(String utteranceId) {
                    notifyTtsState("done", utteranceId);
                }

                @Override
                public void onError(String utteranceId) {
                    notifyTtsState("error", utteranceId);
                }
            });
            setTtsStatus("ready");
        });
    }

    private Voice findVoiceForMode(String voiceMode) {
        if (textToSpeech == null) return null;
        Set<Voice> voices;
        try {
            voices = textToSpeech.getVoices();
        } catch (RuntimeException ignored) {
            return null;
        }
        if (voices == null) return null;

        int desiredGender = "male".equals(voiceMode) ? 1 : -1;
        Voice best = null;
        int bestScore = Integer.MIN_VALUE;
        for (Voice voice : voices) {
            Locale locale = voice.getLocale();
            if (locale == null || !"zh".equalsIgnoreCase(locale.getLanguage())) continue;

            int gender = inferVoiceGender(voice);
            int score = gender == desiredGender ? 1000 : gender == 0 ? 100 : -500;
            if (!voice.isNetworkConnectionRequired()) score += 100;
            if ("CN".equalsIgnoreCase(locale.getCountry())) score += 20;
            score += Math.max(0, Math.min(voice.getQuality(), 400));
            if (best == null || score > bestScore) {
                best = voice;
                bestScore = score;
            }
        }
        return best;
    }

    private int inferVoiceGender(Voice voice) {
        String features = voice.getFeatures() == null ? "" : voice.getFeatures().toString();
        String identity = (voice.getName() + " " + features).toLowerCase(Locale.ROOT);
        if (identity.matches(".*\\b(female|woman|girl)\\b.*") || identity.contains("女")) return -1;
        if (identity.matches(".*\\b(male|man|boy)\\b.*") || identity.contains("男")) return 1;
        return 0;
    }

    private void setTtsStatus(String status) {
        ttsStatus = status;
        syncTtsStatus();
    }

    private void syncTtsStatus() {
        if (web == null) return;
        String value = JSONObject.quote(ttsStatus);
        web.post(() -> web.evaluateJavascript(
                "window.zhiyinTtsAvailability && window.zhiyinTtsAvailability(" + value + ")", null));
    }

    private void notifyTtsState(String state, String utteranceId) {
        if (web == null) return;
        String script = "window.zhiyinTtsChanged && window.zhiyinTtsChanged("
                + JSONObject.quote(state) + "," + JSONObject.quote(utteranceId) + ")";
        web.post(() -> web.evaluateJavascript(script, null));
    }

    private void startSpeech(String text, String voiceMode, String utteranceId) {
        if (!"ready".equals(ttsStatus) || textToSpeech == null) {
            notifyTtsState("error", utteranceId);
            return;
        }
        if (text == null || text.trim().isEmpty() || text.length() > 160
                || utteranceId == null || !utteranceId.matches("[0-9]{1,12}")) {
            notifyTtsState("error", utteranceId == null ? "" : utteranceId);
            return;
        }

        textToSpeech.stop();
        Voice selectedVoice = findVoiceForMode(voiceMode);
        if (selectedVoice != null) textToSpeech.setVoice(selectedVoice);
        float pitch = "male".equals(voiceMode) ? 0.60f : 1.12f;
        if (textToSpeech.setPitch(pitch) != TextToSpeech.SUCCESS) {
            notifyTtsState("error", utteranceId);
            return;
        }
        int result = textToSpeech.speak(
                text.trim(), TextToSpeech.QUEUE_FLUSH, new Bundle(), utteranceId);
        if (result != TextToSpeech.SUCCESS) notifyTtsState("error", utteranceId);
    }

    private void stopSpeech() {
        if (textToSpeech != null) textToSpeech.stop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        syncTtsStatus();
        if (web.getVisibility() == View.INVISIBLE) {
            web.evaluateJavascript(RESET_SESSION, result -> {
                if (resumed) web.setVisibility(View.VISIBLE);
            });
        }
    }

    @Override
    protected void onPause() {
        resumed = false;
        stopSpeech();
        web.setVisibility(View.INVISIBLE);
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(web.getWindowToken(), 0);
        web.evaluateJavascript(RESET_SESSION, null);
        super.onPause();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    private void goBack() {
        web.evaluateJavascript("Boolean(window.zhiyinBack && window.zhiyinBack())", handled -> {
            if (resumed && !"true".equals(handled)) finish();
        });
    }

    @Override
    protected void onDestroy() {
        stopSpeech();
        if (textToSpeech != null) {
            textToSpeech.shutdown();
            textToSpeech = null;
        }
        ((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }

    public final class TtsBridge {
        @JavascriptInterface
        public String status() {
            return ttsStatus;
        }

        @JavascriptInterface
        public void speak(String text, String voiceMode, String utteranceId) {
            runOnUiThread(() -> startSpeech(text, voiceMode, utteranceId));
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(MainActivity.this::stopSpeech);
        }
    }

    private void startConfigExport(String json) {
        if (json == null || json.isEmpty() || json.getBytes(StandardCharsets.UTF_8).length > MAX_CONFIG_BYTES) {
            notifyConfigExport("error");
            return;
        }
        pendingExportConfig = json;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        String stamp = new SimpleDateFormat("yyyyMMdd-HHmm", Locale.CHINA).format(new Date());
        intent.putExtra(Intent.EXTRA_TITLE, "zhiyin-config-" + stamp + ".json");
        startActivityForResult(intent, REQUEST_EXPORT_CONFIG);
    }

    private void startConfigImport() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/json", "text/plain"});
        startActivityForResult(intent, REQUEST_IMPORT_CONFIG);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_EXPORT_CONFIG) {
            String json = pendingExportConfig;
            pendingExportConfig = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                notifyConfigExport("cancelled");
                return;
            }
            try (OutputStream output = getContentResolver().openOutputStream(data.getData())) {
                if (output == null || json == null) throw new IOException("Missing config output");
                output.write(json.getBytes(StandardCharsets.UTF_8));
                notifyConfigExport("success");
            } catch (IOException | RuntimeException ignored) {
                notifyConfigExport("error");
            }
            return;
        }
        if (requestCode == REQUEST_IMPORT_CONFIG) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                notifyConfigImportResult("cancelled");
                return;
            }
            try {
                String json = readConfigText(data.getData());
                String script = "window.zhiyinConfigImported && window.zhiyinConfigImported("
                        + JSONObject.quote(json) + ")";
                web.post(() -> web.evaluateJavascript(script, null));
            } catch (IOException | RuntimeException ignored) {
                notifyConfigImportResult("error");
            }
        }
    }

    private String readConfigText(Uri uri) throws IOException {
        try (InputStream input = getContentResolver().openInputStream(uri);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            if (input == null) throw new IOException("Missing config input");
            byte[] buffer = new byte[4096];
            int total = 0;
            int read;
            while ((read = input.read(buffer)) != -1) {
                total += read;
                if (total > MAX_CONFIG_BYTES) throw new IOException("Config too large");
                output.write(buffer, 0, read);
            }
            return output.toString(StandardCharsets.UTF_8.name());
        }
    }

    private void notifyConfigExport(String status) {
        if (web == null) return;
        String script = "window.zhiyinConfigExportResult && window.zhiyinConfigExportResult("
                + JSONObject.quote(status) + ")";
        web.post(() -> web.evaluateJavascript(script, null));
    }

    private void notifyConfigImportResult(String status) {
        if (web == null) return;
        String script = "window.zhiyinConfigImportResult && window.zhiyinConfigImportResult("
                + JSONObject.quote(status) + ")";
        web.post(() -> web.evaluateJavascript(script, null));
    }

    public final class ConfigBridge {
        @JavascriptInterface
        public void exportConfig(String json) {
            runOnUiThread(() -> startConfigExport(json));
        }

        @JavascriptInterface
        public void importConfig() {
            runOnUiThread(MainActivity.this::startConfigImport);
        }
    }

    private final class LocalContent extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            syncTtsStatus();
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if ("https".equals(url.getScheme()) && ASSET_HOST.equals(url.getEncodedAuthority())
                    && "GET".equals(request.getMethod()) && path != null) {
                String mime = typeFor(path);
                if (mime != null) {
                    try {
                        return new WebResourceResponse(mime, mime.equals("image/png") ? null : "UTF-8",
                                getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {
                        // Unmapped resources get a local 404.
                    }
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        private String typeFor(String path) {
            switch (path) {
                case "/index.html": return "text/html";
                case "/style.css": return "text/css";
                case "/app.js":
                case "/bundle.js": return "application/javascript";
                default: return path.matches("/assets/[a-z-]+\\.png") ? "image/png" : null;
            }
        }
    }
}



