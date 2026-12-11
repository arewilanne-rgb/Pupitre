package fr.pupitre.atelier;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Pupitre : l'interface est une application web locale (assets/www) servie sur une origine https
 * sécurisée (https://appassets.androidplatform.net), ce qui permet les modules ES, le stockage local
 * et WebAudio. Le pont « AndroidBridge » apporte les fonctions natives. Version sans dépendance AndroidX.
 */
public class MainActivity extends Activity {

    static final String ORIGIN = "appassets.androidplatform.net";
    static final String START_URL = "https://" + ORIGIN + "/assets/www/index.html";
    static final int PICK_FILE = 4101;

    WebView webView;
    private final NativeEngine nativeEngine = new NativeEngine();
    BankFolderScanner bankScanner;
    StudioFiles studioFiles;
    ValueCallback<Uri[]> fileCallback;
    MidiManager midiManager;
    AudioManager audioManager;
    AudioDeviceCallback audioCallback;
    String lastRoute = "";
    final Map<Integer, MidiDevice> midiDevices = new HashMap<Integer, MidiDevice>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final int stage = Color.parseColor("#13101A");
        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(stage);
        window.getDecorView().setBackgroundColor(stage);
        window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);

        webView = new WebView(this);
        webView.setBackgroundColor(stage);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        // La WebView ignore son propre padding : on la place dans un cadre qui, lui, laisse la place
        // aux barres système (boutons de navigation de la tablette, barre d'état, encoche).
        final FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(stage);
        frame.addView(webView, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(frame);

        // Les barres système (et l'encoche) ne recouvrent jamais l'interface
        frame.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    // en navigation par gestes, on garde aussi la zone de la barre de gestes
                    android.graphics.Insets g = insets.getInsets(WindowInsets.Type.mandatorySystemGestures());
                    v.setPadding(b.left, b.top, b.right, Math.max(b.bottom, Math.min(g.bottom, b.bottom + 24)));
                    return WindowInsets.CONSUMED;
                }
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
                return insets.consumeSystemWindowInsets();
            }
        });

        bankScanner=new BankFolderScanner(this,webView);studioFiles=new StudioFiles(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse bank=bankScanner.serve(request.getUrl());
                return bank!=null?bank:serveAsset(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (ORIGIN.equals(url.getHost())) return false;
                // Les liens externes s'ouvrent dans le navigateur
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException ignored) { }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(pick, "Choisir un fichier"), PICK_FILE);
                    return true;
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        webView.addJavascriptInterface(new Bridge(this), "AndroidBridge");
        webView.addJavascriptInterface(nativeEngine, "PupitreEngine");
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);

        if (savedInstanceState != null) webView.restoreState(savedInstanceState);
        else webView.loadUrl(START_URL);
        setupMidi();
        setupAudioRoute();
        setupBack();
    }

    // ---------- Fichiers de l'interface (remplace WebViewAssetLoader) ----------
    WebResourceResponse serveAsset(Uri url) {
        if (!ORIGIN.equals(url.getHost())) return null;
        String path = url.getPath();
        if (path == null || !path.startsWith("/assets/")) return null;
        String asset = path.substring("/assets/".length());
        if (asset.contains("..")) return notFound();
        try {
            InputStream in = getAssets().open(asset);
            String mime = mimeOf(asset);
            boolean text = mime.startsWith("text/") || mime.equals("application/json") || mime.equals("image/svg+xml");
            WebResourceResponse r = new WebResourceResponse(mime, text ? "UTF-8" : null, in);
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("Cache-Control", "no-cache");
            r.setResponseHeaders(headers);
            return r;
        } catch (IOException e) {
            return notFound();
        }
    }

    static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<String, String>(),
                new ByteArrayInputStream(new byte[0]));
    }

    static String mimeOf(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".js") || n.endsWith(".mjs")) return "text/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".mp3")) return "audio/mpeg";
        if (n.endsWith(".wav")) return "audio/wav";
        if (n.endsWith(".ogg")) return "audio/ogg";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".woff")) return "font/woff";
        if (n.endsWith(".ttf")) return "font/ttf";
        if (n.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }

    // ---------- Navigation, cycle de vie ----------
    // Android 13+ : geste Retour via OnBackInvokedCallback (obligatoire avec la cible Android 16,
    // qui n'appelle plus onBackPressed). Avant Android 13 : onBackPressed classique.
    Object backCallback;

    void setupBack() {
        if (Build.VERSION.SDK_INT < 33) return;
        OnBackInvokedCallback cb = new OnBackInvokedCallback() {
            @Override
            public void onBackInvoked() {
                handleBack(true);
            }
        };
        backCallback = cb;
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb);
    }

    void handleBack(final boolean modern) {
        webView.evaluateJavascript("(window.pupitreBack && window.pupitreBack()) || false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String result) {
                if ("true".equals(result)) return;
                // rien à fermer dans l'interface : l'appli passe en arrière-plan (comme le système)
                if (modern) moveTaskToBack(true);
                else MainActivity.super.onBackPressed();
            }
        });
    }

    @Override
    public void onBackPressed() {
        handleBack(false);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if(bankScanner.result(requestCode,resultCode,data))return;
        if (requestCode != PICK_FILE) return;
        Uri uri = data != null ? data.getData() : null;
        if (fileCallback != null) fileCallback.onReceiveValue(resultCode == RESULT_OK && uri != null ? new Uri[]{uri} : null);
        fileCallback = null;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if(bankScanner.permissions(requestCode))return;
        super.onRequestPermissionsResult(requestCode,permissions,grantResults);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        // Coupe la musique quand l'appli passe en arrière-plan
        webView.evaluateJavascript("window.pupitrePause && window.pupitrePause()", null);
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
        // moteur audio recréé au retour dans l'appli (sinon son saturé après un passage en arrière-plan)
        webView.evaluateJavascript("window.pupitreResume && window.pupitreResume()", null);
    }

    @Override
    protected void onDestroy() {
        nativeEngine.engineStop();
        webView.removeJavascriptInterface("PupitreEngine");
        if (audioManager != null && audioCallback != null) audioManager.unregisterAudioDeviceCallback(audioCallback);
        for (MidiDevice d : midiDevices.values()) {
            try { d.close(); } catch (Exception ignored) { }
        }
        midiDevices.clear();
        bankScanner.dispose();studioFiles.dispose();
        webView.removeJavascriptInterface("AndroidBridge");
        webView.destroy();
        super.onDestroy();
    }

    // ---------- Sortie audio : haut-parleur, casque filaire ou Bluetooth ----------
    // Le studio agrandit son tampon audio en Bluetooth pour éviter les grésillements.
    String audioRoute() {
        if (audioManager == null) return "speaker";
        boolean bt = false, wired = false;
        for (AudioDeviceInfo d : audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            // A2DP 8, appareil auditif 23, BLE casque 26, BLE enceinte 27, BLE diffusion 30
            if (t == 8 || t == 23 || t == 26 || t == 27 || t == 30) bt = true;
            // casque filaire 3, écouteurs 4, USB 11/12/22
            else if (t == 3 || t == 4 || t == 11 || t == 12 || t == 22) wired = true;
        }
        return bt ? "bluetooth" : wired ? "wired" : "speaker";
    }

    void setupAudioRoute() {
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;
        lastRoute = audioRoute();
        audioCallback = new AudioDeviceCallback() {
            @Override
            public void onAudioDevicesAdded(AudioDeviceInfo[] added) { routeChanged(); }

            @Override
            public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) { routeChanged(); }
        };
        audioManager.registerAudioDeviceCallback(audioCallback, new Handler(Looper.getMainLooper()));
    }

    void routeChanged() {
        String r = audioRoute();
        if (r.equals(lastRoute)) return;
        lastRoute = r;
        sendToWeb("window.pupitreAudioRoute && window.pupitreAudioRoute('" + r + "')");
    }

    // ---------- Claviers MIDI USB ou Bluetooth ----------
    // 3.29.40 : messages MIDI regroupés : une seule tâche postée sur le fil de l'interface tant que la précédente n'a pas
    // vidé le tampon (avant : une tâche et un evaluateJavascript par paquet, des centaines pendant un geste de molette)
    StringBuilder midiPending;
    boolean midiPosted;
    void queueMidi(String js) {
        synchronized (this) {
            if (midiPending == null) midiPending = new StringBuilder();
            midiPending.append(js);
            if (midiPosted) return;
            midiPosted = true;
            webView.post(new MidiFlush(this));
        }
    }
    synchronized String takeMidi() {
        midiPosted = false;
        if (midiPending == null) return "";
        String js = midiPending.toString();
        midiPending.setLength(0);
        return js;
    }
    void flushMidi() { String js = takeMidi(); if (js.length() != 0) webView.evaluateJavascript(js, null); }
    static final class MidiFlush implements Runnable {
        final MainActivity a;
        MidiFlush(MainActivity a) { this.a = a; }
        @Override public void run() { a.flushMidi(); }
    }

    void sendToWeb(final String js) {
        webView.post(new Runnable() {
            @Override
            public void run() { webView.evaluateJavascript(js, null); }
        });
    }

    // 3.29.38 : littéral JavaScript sûr (retours à la ligne, U+2028/U+2029, guillemets) pour les noms de périphériques MIDI
    static String jsString(String s) {
        return org.json.JSONObject.quote(s == null ? "" : s).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
    }

    static String midiName(MidiDeviceInfo info) {
        Bundle p = info.getProperties();
        String n = p.getString(MidiDeviceInfo.PROPERTY_NAME);
        if (n == null) n = p.getString(MidiDeviceInfo.PROPERTY_PRODUCT);
        return n != null ? n : "Clavier MIDI";
    }

    @SuppressWarnings("deprecation")
    void setupMidi() {
        if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_MIDI)) return;
        midiManager = (MidiManager) getSystemService(Context.MIDI_SERVICE);
        if (midiManager == null) return;
        for (MidiDeviceInfo info : midiManager.getDevices()) openMidi(info);
        midiManager.registerDeviceCallback(new MidiManager.DeviceCallback() {
            @Override
            public void onDeviceAdded(MidiDeviceInfo info) { openMidi(info); }

            @Override
            public void onDeviceRemoved(MidiDeviceInfo info) {
                MidiDevice d = midiDevices.remove(info.getId());
                if (d != null) {
                    try { d.close(); } catch (Exception ignored) { }
                }
                sendToWeb("window.pupitreMidiDevice && window.pupitreMidiDevice('removed', " + jsString(midiName(info)) + ")");
            }
        }, new Handler(Looper.getMainLooper()));
    }

    void openMidi(final MidiDeviceInfo info) {
        if (info.getOutputPortCount() == 0 || midiDevices.containsKey(info.getId()) || midiManager == null) return;
        midiManager.openDevice(info, new MidiManager.OnDeviceOpenedListener() {
            @Override
            public void onDeviceOpened(MidiDevice device) {
                if (device == null) return;
                midiDevices.put(info.getId(), device);
                for (int i = 0; i < info.getOutputPortCount(); i++) {
                    MidiOutputPort port = device.openOutputPort(i);
                    if (port == null) continue;
                    final MidiStreamParser parser = new MidiStreamParser();
                    port.connect(new MidiReceiver() {
                        @Override
                        public void onSend(byte[] msg, int offset, int count, long timestamp) {
                            final StringBuilder out = new StringBuilder();
                            parser.feed(msg, offset, count, new MidiStreamParser.Emit() {
                                @Override
                                public void emit(int st, int d1, int d2) {
                                    out.append("window.pupitreMidi&&window.pupitreMidi(").append(st).append(',').append(d1).append(',').append(d2).append(");");
                                }
                            });
                            if (out.length() > 0) queueMidi(out.toString());
                        }
                    });
                }
                sendToWeb("window.pupitreMidiDevice && window.pupitreMidiDevice('added', " + jsString(midiName(info)) + ")");
            }
        }, new Handler(Looper.getMainLooper()));
    }

    /** Fonctions natives exposées à l'interface web. */
    public static class Bridge {
        private final MainActivity activity;

        Bridge(MainActivity activity) { this.activity = activity; }

        @JavascriptInterface public String beginExport(String name,String mime,long bytes){return activity.studioFiles.begin(name,mime,bytes);}
        @JavascriptInterface public boolean appendExport(String id,String data,long offset){return activity.studioFiles.append(id,data,offset);}
        @JavascriptInterface public String finishExport(String id){return activity.studioFiles.finish(id);}
        @JavascriptInterface public void abortExport(String id){activity.studioFiles.abort(id);}
        @JavascriptInterface public String deviceDiagnostics(){return activity.studioFiles.diagnostics();}
        @JavascriptInterface
        public void scanBankFolder(boolean choose) { if(choose)activity.bankScanner.pick();else activity.bankScanner.rescan(); }
        @JavascriptInterface public void scanStorage(boolean requestAccess) { activity.bankScanner.storage(requestAccess); }
        @JavascriptInterface public boolean storageScanAccess() { return activity.bankScanner.hasStorageAccess(); }
        @JavascriptInterface public void acknowledgeScanBatch(String batch) { activity.bankScanner.acknowledge(batch); }
        @JavascriptInterface public void cancelStorageScan() { activity.bankScanner.cancel(); }


        @JavascriptInterface
        public void ready() { /* l'interface est chargée */ }

        /** "bluetooth", "wired" ou "speaker" : où sort le son en ce moment. */
        @JavascriptInterface
        public String audioRoute() { return activity.audioRoute(); }

        /** "landscape" pour le studio, "portrait" pour l'École (les tablettes restent en paysage), "auto" sinon. */
        @JavascriptInterface
        public void setOrientation(final String mode) {
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    boolean tablet = activity.getResources().getConfiguration().smallestScreenWidthDp >= 600;
                    int o;
                    if ("landscape".equals(mode)) o = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
                    else if ("portrait".equals(mode)) o = tablet ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                    else o = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
                    activity.setRequestedOrientation(o);
                }
            });
        }

        /** Garde l'écran allumé pendant la lecture ou quand le clavier est ouvert. */
        @JavascriptInterface
        public void keepAwake(final boolean on) {
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() { activity.webView.setKeepScreenOn(on); }
            });
        }

        /** Nombre de claviers MIDI connectés. */
        @JavascriptInterface
        public int midiCount() { return activity.midiDevices.size(); }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrate(int ms) {
            long duration = Math.max(1, Math.min(120, ms));
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE));
            else vibrator.vibrate(duration);
        }

        /** Enregistre un fichier dans Téléchargements/Pupitre. Renvoie "ok" ou "error". */
        @JavascriptInterface
        public String saveFile(String base64, String name, String mime) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String safeName = name.replaceAll("[^A-Za-z0-9._-]", "_");
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Pupitre");
                    ContentResolver resolver = activity.getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return "error";
                    OutputStream os = resolver.openOutputStream(uri);
                    if (os == null) return "error";
                    try { os.write(bytes); } finally { os.close(); }
                } else {
                    // Android 7 à 9 : dossier Téléchargements propre à l'appli (aucune permission requise)
                    File dir = new File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Pupitre");
                    dir.mkdirs();
                    FileOutputStream fos = new FileOutputStream(new File(dir, safeName));
                    try { fos.write(bytes); } finally { fos.close(); }
                }
                return "ok";
            } catch (Exception e) {
                return "error";
            }
        }

        /** Ouvre la feuille de partage Android avec le fichier (Drive, mail, Bluetooth…). */
        @JavascriptInterface
        public void shareFile(String base64, String name, String mime) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                File dir = new File(activity.getCacheDir(), "exports");
                dir.mkdirs();
                File file = new File(dir, name.replaceAll("[^A-Za-z0-9._-]", "_"));
                FileOutputStream fos = new FileOutputStream(file);
                try { fos.write(bytes); } finally { fos.close(); }
                Uri uri = Uri.parse("content://" + activity.getPackageName() + ".files/exports/" + Uri.encode(file.getName()));
                final Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.putExtra(Intent.EXTRA_SUBJECT, name);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.runOnUiThread(new Runnable() {
                    @Override
                    public void run() { activity.startActivity(Intent.createChooser(send, "Partager le fichier")); }
                });
            } catch (Exception e) {
                activity.runOnUiThread(new Runnable() {
                    @Override
                    public void run() { Toast.makeText(activity, "Partage impossible", Toast.LENGTH_SHORT).show(); }
                });
            }
        }
    }
}


