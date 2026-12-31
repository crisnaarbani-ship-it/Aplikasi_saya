package com.custom.tiktokdl;

import android.app.*;
import android.content.*;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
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
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView webView;
    private WebView bgWebView;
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
        }).start();
    }

    public File exportYtCookies(String targetUrl) {
        File cookieFile = new File(getCacheDir(), "yt_cookies.txt");
        try {
            CountDownLatch latch = new CountDownLatch(1);
            runOnUiThread(() -> {
                bgWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        latch.countDown();
                    }
                });
                bgWebView.loadUrl(targetUrl);
            });
            latch.await(6, TimeUnit.SECONDS);
            Thread.sleep(1200);
            CookieManager.getInstance().flush();

            String ytHost = new String(android.util.Base64.decode("aHR0cHM6Ly9tLnlvdXR1YmUuY29t", 0));
            String rawCookies = CookieManager.getInstance().getCookie(ytHost);
            if (rawCookies != null && !rawCookies.isEmpty()) {
                try (PrintWriter pw = new PrintWriter(new FileWriter(cookieFile))) {
                    pw.println("# Netscape HTTP Cookie File");
                    for (String pair : rawCookies.split(";")) {
                        String[] kv = pair.trim().split("=", 2);
                        if (kv.length == 2) {
                            pw.println(".youtube.com\tTRUE\t/\tTRUE\t2147483647\t" + kv[0] + "\t" + kv[1]);
                        }
                    }
                }
                return cookieFile;
            }
        } catch (Exception ignored) {}
        return null;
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
                String mime = outName.endsWith(".mp3") ? "audio/mpeg" : "video/mp4";
                Uri destUri = DocumentsContract.createDocument(getContentResolver(), parentUri, mime, outName);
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
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Accept", "application/json");
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(12000);
                conn.setDoOutput(true);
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
        public boolean isEngineReady() { return act.engineReady; }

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
        public String getSavedFolder() { return act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_path", "Download"); }

        @JavascriptInterface
        public void fetchMediaInfo(String url) {
            new Thread(() -> {
                String cleanUrl = url.trim();
                boolean isYt = cleanUrl.contains("youtu");
                try {
                    if (!act.engineReady) { YoutubeDL.getInstance().init(act.getApplicationContext()); FFmpeg.getInstance().init(act.getApplicationContext()); act.engineReady = true; }
                    YoutubeDLRequest req = new YoutubeDLRequest(cleanUrl);
                    req.addOption("--no-playlist");
                    req.addOption("--no-check-certificates");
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
                    final String resJson = obj.toString();
                    act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaInfo(" + JSONObject.quote(resJson) + ");", null));
                } catch (Exception e) {
                    if (isYt) {
                        JSONObject fb = act.fallbackWebResolver(cleanUrl);
                        if (fb != null) {
                            try {
                                JSONObject obj = new JSONObject();
                                obj.put("id", String.valueOf(System.currentTimeMillis()));
                                obj.put("title", fb.optString("filename", "Video YouTube"));
                                obj.put("author", "YouTube (Web Resolver)");
                                obj.put("thumb", "");
                                final String resJson = obj.toString();
                                act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaInfo(" + JSONObject.quote(resJson) + ");", null));
                                return;
                            } catch (Exception ignored) {}
                        }
                    }
                    final String err = e.getMessage() != null ? e.getMessage() : "Gagal memproses link";
                    act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaError(" + JSONObject.quote(err) + ");", null));
                }
            }).start();
        }

        @JavascriptInterface
        public void startEngineDownload(String taskId, String url, String quality, String outName) {
            act.progressMap.put(taskId, "0|0|Menyiapkan engine...");
            new Thread(() -> {
                String cleanUrl = url.trim();
                boolean isYt = cleanUrl.contains("youtu");
                File tmpDir = new File(act.getCacheDir(), "dl_" + taskId);
                if (!tmpDir.exists()) tmpDir.mkdirs();
                try {
                    YoutubeDLRequest req = new YoutubeDLRequest(cleanUrl);
                    req.addOption("--no-playlist");
                    req.addOption("--no-check-certificates");
                    req.addOption("-o", new File(tmpDir, "media.%(ext)s").getAbsolutePath());
                    if (isYt) {
                        File ck = new File(act.getCacheDir(), "yt_cookies.txt");
                        if (ck.exists()) req.addOption("--cookies", ck.getAbsolutePath());
                        req.addOption("--extractor-args", "youtube:player_client=mweb,tv_embedded,android_vr");
                    }
                    if ("mp3".equals(quality)) {
                        req.addOption("-x"); req.addOption("--audio-format", "mp3"); req.addOption("--audio-quality", "192K");
                    } else {
                        String h = "1080";
                        if ("hd".equals(quality)) h = "720"; else if ("750p".equals(quality)) h = "750"; else if ("360p".equals(quality)) h = "360"; else if ("144p".equals(quality)) h = "144";
                        req.addOption("-f", "bestvideo[height<=" + h + "][vcodec^=avc]+bestaudio[ext=m4a]/bestvideo[height<=" + h + "]+bestaudio/best[height<=" + h + "]/best");
                        req.addOption("--merge-output-format", "mp4");
                    }
                    YoutubeDL.getInstance().execute(req, taskId, (progress, eta, line) -> {
                        int p = Math.max(0, Math.min(99, Math.round(progress)));
                        act.progressMap.put(taskId, "0|" + p + "|" + (p >= 99 ? "Menggabungkan..." : "Mengunduh " + p + "%"));
                        return kotlin.Unit.INSTANCE;
                    });
                    File[] files = tmpDir.listFiles();
                    if (files != null && files.length > 0) act.moveOutputFile(files[0], outName);
                    tmpDir.delete();
                    act.progressMap.put(taskId, "1|100|Selesai");
                } catch (Exception e) {
                    if (isYt) {
                        act.progressMap.put(taskId, "0|15|Beralih ke jalur cadangan...");
                        JSONObject fb = act.fallbackWebResolver(cleanUrl);
                        if (fb != null && fb.has("url")) {
                            try {
                                HttpURLConnection c = (HttpURLConnection) new URL(fb.getString("url")).openConnection();
                                int tot = c.getContentLength();
                                File outTmp = new File(tmpDir, outName);
                                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(outTmp)) {
                                    byte[] buf = new byte[8192]; int len; long cur = 0;
                                    while ((len = in.read(buf)) > 0) {
                                        out.write(buf, 0, len); cur += len;
                                        int pct = tot > 0 ? (int) ((cur * 95) / tot) : 50;
                                        act.progressMap.put(taskId, "0|" + pct + "|Mengunduh cadangan " + pct + "%");
                                    }
                                }
                                act.moveOutputFile(outTmp, outName);
                                tmpDir.delete();
                                act.progressMap.put(taskId, "1|100|Selesai");
                                return;
                            } catch (Exception ignored) {}
                        }
                    }
                    act.progressMap.put(taskId, "2|0|Gagal: " + (e.getMessage() != null ? e.getMessage() : "Error"));
                }
            }).start();
        }

        @JavascriptInterface
        public String getTaskProgress(String taskId) { return act.progressMap.getOrDefault(taskId, "1|100|Selesai"); }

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
                if (f1.exists() && f1.delete()) ok = true;
                if (f2.exists() && f2.delete()) ok = true;
            } catch (Exception ignored) {}
            return ok;
        }

        @JavascriptInterface
        public void openFileLocation() {
            try { act.startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (Exception e) { Toast.makeText(act, "Buka File Manager di folder pilihan", Toast.LENGTH_SHORT).show(); }
        }
    }
}
