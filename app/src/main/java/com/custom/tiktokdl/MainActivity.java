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
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView webView;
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

        new Thread(() -> {
            try {
                YoutubeDL.getInstance().init(getApplicationContext());
                FFmpeg.getInstance().init(getApplicationContext());
                try { YoutubeDL.getInstance().updateYoutubeDL(getApplicationContext(), YoutubeDL.UpdateChannel._STABLE); } catch (Exception ignored) {}
                engineReady = true;
                runOnUiThread(() -> webView.evaluateJavascript("if(window.onEngineReady)onEngineReady(true);", null));
            } catch (Exception e) {
                final String err = e.getMessage();
                runOnUiThread(() -> Toast.makeText(this, "Init engine gagal: " + err, Toast.LENGTH_LONG).show());
            }
        }).start();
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
    private File moveOutputFile(File src, String outName) {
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
                    return null;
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
        return dest;
    }

    private String normalizeUrl(String raw) {
        if (raw == null) return "";
        String u = raw.trim();
        if (u.contains("https://youtube.com")) {
            u = u.replace("https://youtube.com", "https://youtube.com");
        }
        return u;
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
                try {
                    if (!act.engineReady) { YoutubeDL.getInstance().init(act.getApplicationContext()); FFmpeg.getInstance().init(act.getApplicationContext()); act.engineReady = true; }
                    YoutubeDLRequest req = new YoutubeDLRequest(act.normalizeUrl(url));
                    req.addOption("--extractor-args", "youtube:player_client=tv_embedded,android_vr,mediaconnect");
                    req.addOption("--geo-bypass");
                    req.addOption("--no-playlist");
                    req.addOption("--extractor-args", "youtube:player_client=android,ios,tv");
                    req.addOption("--no-check-certificates");
                    req.addOption("--force-ipv4");
                    VideoInfo info = YoutubeDL.getInstance().getInfo(req);
                    JSONObject obj = new JSONObject();
                    obj.put("ok", true);
                    obj.put("id", info.getId() != null ? info.getId() : String.valueOf(System.currentTimeMillis()));
                    obj.put("title", info.getTitle() != null ? info.getTitle() : "Media Video");
                    obj.put("author", info.getUploader() != null ? info.getUploader() : "Creator");
                    obj.put("thumb", info.getThumbnail() != null ? info.getThumbnail() : "");
                    obj.put("duration", info.getDuration());
                    final String resJson = obj.toString();
                    act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaInfo(" + JSONObject.quote(resJson) + ");", null));
                } catch (Exception e) {
                    final String err = e.getMessage() != null ? e.getMessage() : "Gagal memproses link";
                    act.runOnUiThread(() -> act.webView.evaluateJavascript("onMediaError(" + JSONObject.quote(err) + ");", null));
                }
            }).start();
        }
        @JavascriptInterface
        public void startEngineDownload(String taskId, String url, String quality, String outName) {
            act.progressMap.put(taskId, "0|0|Menyiapkan engine...");
            new Thread(() -> {
                try {
                    File tmpDir = new File(act.getCacheDir(), "dl_" + taskId);
                    if (!tmpDir.exists()) tmpDir.mkdirs();
                    YoutubeDLRequest req = new YoutubeDLRequest(act.normalizeUrl(url));
                    req.addOption("--extractor-args", "youtube:player_client=tv_embedded,android_vr,mediaconnect");
                    req.addOption("--geo-bypass");
                    req.addOption("--no-playlist");
                    req.addOption("--extractor-args", "youtube:player_client=android,ios,tv");
                    req.addOption("--no-check-certificates");
                    req.addOption("--force-ipv4");
                    req.addOption("--no-mtime");
                    req.addOption("-o", new File(tmpDir, "media.%(ext)s").getAbsolutePath());

                    if ("mp3".equals(quality)) {
                        req.addOption("-x");
                        req.addOption("--audio-format", "mp3");
                        req.addOption("--audio-quality", "192K");
                    } else {
                        String h = "1080";
                        if ("hd".equals(quality)) h = "720";
                        else if ("750p".equals(quality)) h = "750";
                        else if ("360p".equals(quality)) h = "360";
                        else if ("144p".equals(quality)) h = "144";
                        req.addOption("-f", "bestvideo[height<=" + h + "][vcodec^=avc]+bestaudio[ext=m4a]/bestvideo[height<=" + h + "]+bestaudio/best[height<=" + h + "]/best");
                        req.addOption("--merge-output-format", "mp4");
                    }

                    YoutubeDL.getInstance().execute(req, taskId, (progress, etaInSeconds, line) -> {
                        int p = Math.max(0, Math.min(99, Math.round(progress)));
                        String st = (p >= 99) ? "Menggabungkan video & audio..." : ("Mengunduh " + p + "% (sisa " + etaInSeconds + "d)");
                        act.progressMap.put(taskId, "0|" + p + "|" + st);
                        return kotlin.Unit.INSTANCE;
                    });

                    File[] files = tmpDir.listFiles();
                    if (files != null && files.length > 0) {
                        act.moveOutputFile(files[0], outName);
                    }
                    tmpDir.delete();
                    act.progressMap.put(taskId, "1|100|Selesai");
                } catch (Exception e) {
                    act.progressMap.put(taskId, "2|0|Gagal: " + (e.getMessage() != null ? e.getMessage() : "Error"));
                }
            }).start();
        }

        @JavascriptInterface
        public String getTaskProgress(String taskId) {
            return act.progressMap.getOrDefault(taskId, "1|100|Selesai");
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
