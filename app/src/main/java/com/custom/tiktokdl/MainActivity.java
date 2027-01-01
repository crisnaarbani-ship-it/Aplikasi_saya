package com.custom.tiktokdl;

import android.app.*;
import android.content.*;
import android.content.pm.PackageInfo;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.webkit.*;
import android.widget.*;
import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.youtubedl_android.mapper.VideoInfo;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView webView, bgWebView;
    private static final int REQ_FOLDER = 1001;
    private volatile boolean engineReady = false;
    private final ConcurrentHashMap<String, String> progressMap = new ConcurrentHashMap<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.clearCache(true);
        webView.addJavascriptInterface(new WebAppInterface(this), "AndroidBridge");
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);

        bgWebView = new WebView(this);
        WebSettings bs = bgWebView.getSettings();
        bs.setJavaScriptEnabled(true);
        bs.setDomStorageEnabled(true);
        bs.setUserAgentString("Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(bgWebView, true);

        new Thread(() -> {
            try {
                YoutubeDL.getInstance().init(getApplicationContext());
                FFmpeg.getInstance().init(getApplicationContext());
                engineReady = true;
                runOnUiThread(() -> webView.evaluateJavascript("if(window.onEngineReady)onEngineReady(true);", null));
            } catch (Exception ignored) {}
            if (getSharedPreferences("tk_prefs", MODE_PRIVATE).getBoolean("auto_update", true)) {
                checkGithubUpdate(true);
            }
        }).start();
    }

    public void checkGithubUpdate(boolean silent) {
        if (!silent) {
            runOnUiThread(() -> {
                webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(35,'Mengecek rilis GitHub...');", null);
            });
        }
        new Thread(() -> {
            try {
                String apiRel = new String(android.util.Base64.decode("aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbS9yZXBvcy9jcmlzbmFhcmJhbmktc2hpcC1pdC9BcGxpa2FzaV9zYXlhL3JlbGVhc2VzL2xhdGVzdA==", 0));
                HttpURLConnection c = (HttpURLConnection) new URL(apiRel).openConnection();
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setRequestProperty("User-Agent", "MediaSaverPro-Updater");
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                if (c.getResponseCode() != 200) throw new Exception("GitHub API HTTP " + c.getResponseCode());

                BufferedReader br = new BufferedReader(new InputStreamReader(c.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
                JSONObject relObj = new JSONObject(sb.toString());
                org.json.JSONArray assets = relObj.optJSONArray("assets");

                String verJsonUrl = "";
                String apkUrl = "";
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.getJSONObject(i);
                        String nm = a.optString("name", "");
                        String dl = a.optString("browser_download_url", "");
                        if (nm.equals("version.json")) verJsonUrl = dl;
                        if (nm.endsWith(".apk")) apkUrl = dl;
                    }
                }
                if (verJsonUrl.isEmpty()) {
                    verJsonUrl = new String(android.util.Base64.decode("aHR0cHM6Ly9yYXcuZ2l0aHVidXNlcmNvbnRlbnQuY29tL2NyaXNuYWFyYmFuaS1zaGlwLWl0L0FwbGlrYXNpX3NheWEvbWFpbi92ZXJzaW9uLmpzb24=", 0)) + "?t=" + System.currentTimeMillis();
                }

                HttpURLConnection vc = (HttpURLConnection) new URL(verJsonUrl).openConnection();
                vc.setInstanceFollowRedirects(true);
                vc.setRequestProperty("User-Agent", "MediaSaverPro-Updater");
                vc.setConnectTimeout(10000);
                if (vc.getResponseCode() != 200) throw new Exception("Version HTTP " + vc.getResponseCode());

                BufferedReader vbr = new BufferedReader(new InputStreamReader(vc.getInputStream()));
                StringBuilder vsb = new StringBuilder();
                while ((line = vbr.readLine()) != null) vsb.append(line);
                JSONObject jo = new JSONObject(vsb.toString());

                int remoteCode = jo.optInt("versionCode", 0);
                String remoteName = jo.optString("versionName", "");
                String notes = jo.optString("changelog", "Pembaruan aplikasi tersedia.");
                if (apkUrl.isEmpty()) {
                    apkUrl = new String(android.util.Base64.decode("aHR0cHM6Ly9naXRodWIuY29tL2NyaXNuYWFyYmFuaS1zaGlwLWl0L0FwbGlrYXNpX3NheWEvcmVsZWFzZXMvbGF0ZXN0L2Rvd25sb2FkL2FwcC1yZWxlYXNlLmFwaw==", 0));
                }

                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                long localCode = android.os.Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;

                final String finalApkUrl = apkUrl;
                runOnUiThread(() -> {
                    if (remoteCode > localCode) {
                        webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(100,'Pembaruan v" + remoteName + " ditemukan!');", null);
                        webView.evaluateJavascript("showAppUpdate(" + JSONObject.quote(remoteName) + "," + JSONObject.quote(notes) + "," + JSONObject.quote(finalApkUrl) + ");", null);
                    } else if (!silent) {
                        webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(100,'✓ Versi terbaru (v" + pi.versionName + ")');", null);
                        Toast.makeText(this, "Aplikasi sudah versi terbaru (v" + pi.versionName + ")", Toast.LENGTH_SHORT).show();
                    }
                });
            } catch (Exception e) {
                if (!silent) {
                    final String msg = e.getMessage() != null ? e.getMessage() : "Gagal terhubung";
                    runOnUiThread(() -> {
                        webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(-1,'" + msg.replace("'", "") + "');", null);
                        Toast.makeText(this, "Gagal cek update: " + msg, Toast.LENGTH_LONG).show();
                    });
                }
            }
        }).start();
    }

    public void downloadAndInstallApk(String apkUrl) {
        new Thread(() -> {
            try {
                runOnUiThread(() -> webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(0,'Menghubungkan ke GitHub Releases...');", null));
                File dlDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dlDir != null && !dlDir.exists()) dlDir.mkdirs();
                File outApk = new File(dlDir != null ? dlDir : getCacheDir(), "update_app.apk");
                if (outApk.exists()) outApk.delete();

                String curUrl = apkUrl;
                HttpURLConnection c = null;
                for (int i = 0; i < 6; i++) {
                    c = (HttpURLConnection) new URL(curUrl).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setRequestProperty("User-Agent", "MediaSaverPro-Updater");
                    c.setConnectTimeout(12000);
                    c.setReadTimeout(20000);
                    int code = c.getResponseCode();
                    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                        String loc = c.getHeaderField("Location");
                        if (loc == null) break;
                        curUrl = new URL(new URL(curUrl), loc).toString();
                    } else {
                        break;
                    }
                }
                if (c == null || c.getResponseCode() != 200) {
                    throw new Exception("HTTP " + (c != null ? c.getResponseCode() : 0));
                }

                int total = c.getContentLength();
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(outApk)) {
                    byte[] buf = new byte[8192]; int len; long cur = 0; int lastPct = -1;
                    while ((len = in.read(buf)) > 0) {
                        out.write(buf, 0, len);
                        cur += len;
                        int pct = total > 0 ? (int)((cur * 100L) / total) : 50;
                        if (pct != lastPct) {
                            lastPct = pct;
                            String mbInfo = total > 0 ? String.format("%.1f / %.1f MB", cur/1048576.0, total/1048576.0) : String.format("%.1f MB", cur/1048576.0);
                            final int fp = pct;
                            final String msg = "Mengunduh pembaruan " + fp + "% (" + mbInfo + ")";
                            runOnUiThread(() -> webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(" + fp + "," + JSONObject.quote(msg) + ");", null));
                        }
                    }
                }
                if (outApk.length() < 1000000L) {
                    throw new Exception("File APK tidak valid (" + outApk.length() + " B)");
                }
                runOnUiThread(() -> webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(100,'Selesai! Membuka pemasang aplikasi...');", null));
                Thread.sleep(500);
                Uri apkUri = androidx.core.content.FileProvider.getUriForFile(this, "com.custom.tiktokdl.provider", outApk);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception e) {
                final String err = e.getMessage() != null ? e.getMessage() : "Error";
                runOnUiThread(() -> {
                    webView.evaluateJavascript("if(window.onUpdProg)onUpdProg(-1,'Gagal mengunduh update');", null);
                    Toast.makeText(this, "Gagal memasang APK: " + err, Toast.LENGTH_LONG).show();
                });
            }
        }).start();
    }
    public File exportYtCookies(String targetUrl) {
        File cookieFile = new File(getCacheDir(), "yt_cookies.txt");
        try {
            CountDownLatch latch = new CountDownLatch(1);
            runOnUiThread(() -> {
                bgWebView.setWebViewClient(new WebViewClient() { @Override public void onPageFinished(WebView v, String u) { latch.countDown(); } });
                bgWebView.loadUrl(targetUrl);
            });
            latch.await(6, TimeUnit.SECONDS);
            Thread.sleep(1000);
            CookieManager.getInstance().flush();
            String ytHost = new String(android.util.Base64.decode("aHR0cHM6Ly9tLnlvdXR1YmUuY29t", 0));
            String raw = CookieManager.getInstance().getCookie(ytHost);
            if (raw != null && !raw.isEmpty()) {
                try (PrintWriter pw = new PrintWriter(new FileWriter(cookieFile))) {
                    pw.println("# Netscape HTTP Cookie File");
                    for (String p : raw.split(";")) {
                        String[] kv = p.trim().split("=", 2);
                        if (kv.length == 2) pw.println(".youtube.com\tTRUE\t/\tTRUE\t2147483647\t" + kv[0] + "\t" + kv[1]);
                    }
                }
                return cookieFile;
            }
        } catch (Exception ignored) {}
        return null;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.evaluateJavascript("if(window.refreshPermStatus)refreshPermStatus();", null);
        }
    }

    public void runPostAction(String outName, String action) {
        if ("folder".equals(action)) {
            try { startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) {}
            return;
        }
        if (!"open".equals(action)) return;
        try {
            String mime = DocumentDownloader.getMimeType(outName);
            String low = outName.toLowerCase();
            if (low.endsWith(".mp4")) mime = "video/mp4";
            else if (low.endsWith(".mp3")) mime = "audio/mpeg";
            else if (low.endsWith(".pdf")) mime = "application/pdf";
            else if (low.endsWith(".zip")) mime = "application/zip";
            else if (low.endsWith(".doc") || low.endsWith(".docx")) mime = "application/msword";
            else if (low.endsWith(".xls") || low.endsWith(".xlsx")) mime = "application/vnd.ms-excel";

            Uri targetUri = null;
            String treeStr = getSharedPreferences("tk_prefs", MODE_PRIVATE).getString("folder_uri", "");
            if (!treeStr.isEmpty()) {
                Uri treeUri = Uri.parse(treeStr);
                targetUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri) + "/" + outName);
            } else {
                File f = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), outName);
                if (f.exists()) targetUri = androidx.core.content.FileProvider.getUriForFile(this, "com.custom.tiktokdl.provider", f);
            }
            if (targetUri != null) {
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(targetUri, mime);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            }
        } catch (Exception e) {
            runOnUiThread(() -> Toast.makeText(this, "File tersimpan, tidak ada aplikasi pembuka otomatis", Toast.LENGTH_SHORT).show());
        }
    }

    public void saveFolder(String path, String uriStr) {
        if (path == null || path.trim().isEmpty()) path = "Download";
        path = path.replaceAll("^/+|/+$", "");
        SharedPreferences.Editor ed = getSharedPreferences("tk_prefs", MODE_PRIVATE).edit().putString("folder_path", path);
        if (uriStr != null) ed.putString("folder_uri", uriStr); else ed.remove("folder_uri");
        ed.apply();
        final String fp = path;
        runOnUiThread(() -> {
            Toast.makeText(this, "Folder aktif: " + fp, Toast.LENGTH_SHORT).show();
            if (webView != null) webView.evaluateJavascript("if(window.updateFolderLabel)updateFolderLabel();", null);
        });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_FOLDER && res == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            try { getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (Exception ignored) {}
            String doc = DocumentsContract.getTreeDocumentId(uri);
            saveFolder((doc != null && doc.contains(":")) ? doc.split(":", 2)[1] : "Download", uri.toString());
        }
    }

    private void moveOutputFile(File src, String outName) {
        String treeStr = getSharedPreferences("tk_prefs", MODE_PRIVATE).getString("folder_uri", "");
        if (!treeStr.isEmpty()) {
            try {
                Uri treeUri = Uri.parse(treeStr);
                Uri parentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri));
                Uri destUri = DocumentsContract.createDocument(getContentResolver(), parentUri, outName.endsWith(".mp3") ? "audio/mpeg" : "video/mp4", outName);
                if (destUri != null) {
                    try (InputStream in = new FileInputStream(src); OutputStream out = getContentResolver().openOutputStream(destUri)) {
                        byte[] buf = new byte[8192]; int len;
                        while ((len = in.read(buf)) > 0) out.write(buf, 0, len);
                    }
                    src.delete();
                    MediaScannerConnection.scanFile(this, new String[]{Environment.getExternalStorageDirectory().getPath()}, null, null);
                    return;
                }
            } catch (Exception ignored) {}
        }
        File pubDl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!pubDl.exists()) pubDl.mkdirs();
        File dest = new File(pubDl, outName);
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[8192]; int len;
            while ((len = in.read(buf)) > 0) out.write(buf, 0, len);
        } catch (Exception ignored) {}
        src.delete();
        MediaScannerConnection.scanFile(this, new String[]{dest.getAbsolutePath()}, null, null);
    }

    public JSONObject fallbackWebResolver(String videoUrl) {
        String[] apis = new String[]{
            new String(android.util.Base64.decode("aHR0cHM6Ly9hcGkuY29iYWx0LnRvb2xzLw==", 0)),
            new String(android.util.Base64.decode("aHR0cHM6Ly9jb2JhbHQtYXBpLm1lZGlhdG9vbHMuY2M=", 0))
        };
        for (String api : apis) {
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(api).openConnection();
                conn.setRequestMethod("POST"); conn.setRequestProperty("Accept", "application/json"); conn.setRequestProperty("Content-Type", "application/json");
                conn.setConnectTimeout(8000); conn.setReadTimeout(12000); conn.setDoOutput(true);
                String body = "{\"url\":\"" + videoUrl.replace("\"", "") + "\",\"videoQuality\":\"720\"}";
                try (OutputStream os = conn.getOutputStream()) { os.write(body.getBytes("UTF-8")); }
                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder sb = new StringBuilder(); String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    JSONObject res = new JSONObject(sb.toString());
                    if (res.has("url")) return res;
                }
            } catch (Exception ignored) {}
        }
        return null;
    }
    public static class WebAppInterface {
        MainActivity act;
        WebAppInterface(MainActivity a) { act = a; }

        @JavascriptInterface
        public String getAppVersion() {
            try { return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName; }
            catch (Exception e) { return "2.2"; }
        }

        @JavascriptInterface
        public void saveQrisToGallery() {
            new Thread(() -> {
                try {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
                    if (!dir.exists()) dir.mkdirs();
                    File out = new File(dir, "QRIS_Donasi_MediaSaver.jpg");
                    try (InputStream in = act.getAssets().open("qris.jpg"); OutputStream os = new FileOutputStream(out)) {
                        byte[] buf = new byte[8192]; int len;
                        while ((len = in.read(buf)) > 0) os.write(buf, 0, len);
                    }
                    MediaScannerConnection.scanFile(act, new String[]{out.getAbsolutePath()}, null, null);
                    act.runOnUiThread(() -> Toast.makeText(act, "QRIS tersimpan di Pictures/QRIS_Donasi_MediaSaver.jpg", Toast.LENGTH_LONG).show());
                } catch (Exception e) {
                    act.runOnUiThread(() -> Toast.makeText(act, "Gagal menyimpan QRIS", Toast.LENGTH_SHORT).show());
                }
            }).start();
        }

        @JavascriptInterface
        public void triggerPostAction(String outName, String action) {
            act.runPostAction(outName, action);
        }

        @JavascriptInterface
        public void startDocumentDownload(String taskId, String rawUrl, String outName) {
            DocumentDownloader.download(act, taskId, rawUrl, outName, act.progressMap);
        }

        @JavascriptInterface public boolean getAutoUpdate() { return act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getBoolean("auto_update", true); }
        @JavascriptInterface public void setAutoUpdate(boolean v) { act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).edit().putBoolean("auto_update", v).apply(); }
        @JavascriptInterface public void checkUpdateNow() { act.checkGithubUpdate(false); }
        @JavascriptInterface public void installApkUrl(String url) { act.downloadAndInstallApk(url); }
        @JavascriptInterface public String getSavedFolder() { return act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_path", "Download"); }
        @JavascriptInterface public String getTaskProgress(String id) { return act.progressMap.getOrDefault(id, "1|100|Selesai"); }

        @JavascriptInterface
        public boolean isBatteryIgnored() {
            if (Build.VERSION.SDK_INT >= 23) {
                PowerManager pm = (PowerManager) act.getSystemService(Context.POWER_SERVICE);
                return pm != null && pm.isIgnoringBatteryOptimizations(act.getPackageName());
            }
            return true;
        }

        @JavascriptInterface
        public void openBatterySettings() {
            try { act.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (Exception e) { try { act.startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } catch (Exception ignored) {} }
        }

        @JavascriptInterface
        public boolean isStorageGranted() {
            if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
            return act.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) == android.content.pm.PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void openStorageSettings() {
            try {
                if (Build.VERSION.SDK_INT >= 30) act.startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + act.getPackageName())));
                else act.requestPermissions(new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE, android.Manifest.permission.READ_EXTERNAL_STORAGE}, 2002);
            } catch (Exception e) { act.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()))); }
        }

        @JavascriptInterface
        public void updateYtDlpEngine() {
            act.runOnUiThread(() -> Toast.makeText(act, "Memperbarui engine yt-dlp...", Toast.LENGTH_SHORT).show());
            new Thread(() -> {
                try { YoutubeDL.getInstance().updateYoutubeDL(act.getApplicationContext(), YoutubeDL.UpdateChannel._STABLE); act.runOnUiThread(() -> Toast.makeText(act, "Engine yt-dlp berhasil diperbarui!", Toast.LENGTH_SHORT).show()); }
                catch (Exception e) { act.runOnUiThread(() -> Toast.makeText(act, "Engine sudah versi terbaru", Toast.LENGTH_SHORT).show()); }
            }).start();
        }

        @JavascriptInterface
        public void clearTempCache() {
            try {
                File[] files = act.getCacheDir().listFiles();
                if (files != null) for (File f : files) if (f.getName().startsWith("dl_")) { if (f.isDirectory()) for (File c : f.listFiles()) c.delete(); f.delete(); }
                act.runOnUiThread(() -> Toast.makeText(act, "Cache sementara dibersihkan", Toast.LENGTH_SHORT).show());
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void pickDownloadFolder() {
            act.runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    act.startActivityForResult(i, REQ_FOLDER);
                } catch (Exception e) { Toast.makeText(act, "Pemilih folder tidak tersedia", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface
        public void fetchMediaInfo(String url) {
            new Thread(() -> {
                String cleanUrl = url.trim(); boolean isYt = cleanUrl.contains("youtu");
                try {
                    if (!act.engineReady) { YoutubeDL.getInstance().init(act.getApplicationContext()); FFmpeg.getInstance().init(act.getApplicationContext()); act.engineReady = true; }
                    YoutubeDLRequest req = new YoutubeDLRequest(cleanUrl);
                    req.addOption("--no-playlist"); req.addOption("--no-check-certificates");
                    if (isYt) {
                        File ck = act.exportYtCookies(cleanUrl);
                        if (ck != null && ck.exists()) req.addOption("--cookies", ck.getAbsolutePath());
                        req.addOption("--extractor-args", "youtube:player_client=mweb,tv_embedded,android_vr");
                    }
                    VideoInfo info = YoutubeDL.getInstance().getInfo(req);
                    JSONObject obj = new JSONObject();
                    obj.put("id", info.getId() != null ? info.getId() : String.valueOf(System.currentTimeMillis()));
                    obj.put("title", info.getTitle() != null ? info.getTitle() : "Media Video");
                    obj.put("author", info.getUploader() != null ? info.getUploader() : (isYt ? "YouTube" : "TikTok"));
                    obj.put("thumb", info.getThumbnail() != null ? info.getThumbnail() : "");
                    act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaInfo(" + JSONObject.quote(obj.toString()) + ");", null));
                } catch (Exception e) {
                    if (isYt) {
                        JSONObject fb = act.fallbackWebResolver(cleanUrl);
                        if (fb != null) {
                            try {
                                JSONObject obj = new JSONObject();
                                obj.put("id", String.valueOf(System.currentTimeMillis()));
                                obj.put("title", fb.optString("filename", "Video YouTube"));
                                obj.put("author", "YouTube"); obj.put("thumb", "");
                                act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaInfo(" + JSONObject.quote(obj.toString()) + ");", null));
                                return;
                            } catch (Exception ignored) {}
                        }
                    }
                    act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaError(" + JSONObject.quote(e.getMessage() != null ? e.getMessage() : "Gagal") + ");", null));
                }
            }).start();
        }

        @JavascriptInterface
        public void startEngineDownload(String taskId, String url, String quality, String outName) {
            act.progressMap.put(taskId, "0|0|Menyiapkan...");
            new Thread(() -> {
                String cleanUrl = url.trim(); boolean isYt = cleanUrl.contains("youtu");
                File tmpDir = new File(act.getCacheDir(), "dl_" + taskId); if (!tmpDir.exists()) tmpDir.mkdirs();
                try {
                    YoutubeDLRequest req = new YoutubeDLRequest(cleanUrl);
                    req.addOption("--no-playlist"); req.addOption("--no-check-certificates");
                    req.addOption("-o", new File(tmpDir, "media.%(ext)s").getAbsolutePath());
                    if (isYt) {
                        File ck = new File(act.getCacheDir(), "yt_cookies.txt");
                        if (ck.exists()) req.addOption("--cookies", ck.getAbsolutePath());
                        req.addOption("--extractor-args", "youtube:player_client=mweb,tv_embedded,android_vr");
                    }
                    if ("mp3".equals(quality)) { req.addOption("-x"); req.addOption("--audio-format", "mp3"); req.addOption("--audio-quality", "192K"); }
                    else {
                        String h = "1080"; if ("hd".equals(quality)) h = "720"; else if ("750p".equals(quality)) h = "750"; else if ("360p".equals(quality)) h = "360"; else if ("144p".equals(quality)) h = "144";
                        req.addOption("-f", "bestvideo[height<=" + h + "][vcodec^=avc]+bestaudio[ext=m4a]/bestvideo[height<=" + h + "]+bestaudio/best[height<=" + h + "]/best");
                        req.addOption("--merge-output-format", "mp4");
                    }
                    YoutubeDL.getInstance().execute(req, taskId, (progress, eta, line) -> {
                        int p = Math.max(0, Math.min(99, Math.round(progress)));
                        act.progressMap.put(taskId, "0|" + p + "|" + (p >= 99 ? "Menggabungkan..." : "Mengunduh " + p + "%"));
                        return kotlin.Unit.INSTANCE;
                    });
                    File[] files = tmpDir.listFiles(); if (files != null && files.length > 0) act.moveOutputFile(files[0], outName);
                    tmpDir.delete(); act.progressMap.put(taskId, "1|100|Selesai");
                } catch (Exception e) {
                    if (isYt) {
                        act.progressMap.put(taskId, "0|15|Jalur cadangan...");
                        JSONObject fb = act.fallbackWebResolver(cleanUrl);
                        if (fb != null && fb.has("url")) {
                            try {
                                HttpURLConnection c = (HttpURLConnection) new URL(fb.getString("url")).openConnection();
                                int tot = c.getContentLength(); File outTmp = new File(tmpDir, outName);
                                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(outTmp)) {
                                    byte[] buf = new byte[8192]; int len; long cur = 0;
                                    while ((len = in.read(buf)) > 0) { out.write(buf, 0, len); cur += len; int pct = tot > 0 ? (int)((cur * 95) / tot) : 50; act.progressMap.put(taskId, "0|" + pct + "|Mengunduh " + pct + "%"); }
                                }
                                act.moveOutputFile(outTmp, outName); tmpDir.delete(); act.progressMap.put(taskId, "1|100|Selesai"); return;
                            } catch (Exception ignored) {}
                        }
                    }
                    act.progressMap.put(taskId, "2|0|Gagal mengunduh");
                }
            }).start();
        }

        @JavascriptInterface
        public boolean deletePermanentFile(long id, String fn, String dir) {
            boolean ok = false;
            try {
                String treeStr = act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_uri", "");
                if (!treeStr.isEmpty()) {
                    Uri treeUri = Uri.parse(treeStr);
                    Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri) + "/" + fn);
                    if (DocumentsContract.deleteDocument(act.getContentResolver(), fileUri)) ok = true;
                }
                File f1 = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), fn);
                File f2 = new File(new File(Environment.getExternalStorageDirectory(), dir != null ? dir : "Download"), fn);
                if (f1.exists() && f1.delete()) ok = true; if (f2.exists() && f2.delete()) ok = true;
            } catch (Exception ignored) {}
            return ok;
        }


            @JavascriptInterface
    public void openDownloadedFile(String fn, String dir) {
        try {
            String low = fn.toLowerCase();
            String mime = DocumentDownloader.getMimeType(fn);
            if (low.endsWith(".mp4") || low.endsWith(".mkv") || low.endsWith(".webm")) mime = "video/mp4";
            else if (low.endsWith(".mp3") || low.endsWith(".m4a")) mime = "audio/mpeg";

            String treeStr = act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_uri", "");
            Uri targetUri = null;
            if (!treeStr.isEmpty()) {
                Uri treeUri = Uri.parse(treeStr);
                targetUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri) + "/" + fn);
            } else {
                File f = new File(new File(Environment.getExternalStorageDirectory(), dir != null && !dir.isEmpty() ? dir : "Download"), fn);
                if (!f.exists()) f = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), fn);
                if (f.exists()) {
                    targetUri = androidx.core.content.FileProvider.getUriForFile(act, "com.custom.tiktokdl.provider", f);
                }
            }
            if (targetUri != null) {
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(targetUri, mime);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(Intent.createChooser(intent, "Buka file dengan..."));
            } else {
                openFileLocation();
            }
        } catch (Exception e) {
            openFileLocation();
        }
    }

        @JavascriptInterface
        public void openFileLocation() {
            try { act.startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (Exception e) { Toast.makeText(act, "Buka File Manager di folder pilihan", Toast.LENGTH_SHORT).show(); }
        }
    }
}
