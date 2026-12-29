package com.custom.tiktokdl;

import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends Activity {
    private WebView webView;
    private static final int REQ_FOLDER = 1001;
    private final Set<Long> movedIds = new HashSet<>();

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
    }

    public void saveFolder(String path, String uriStr) {
        if (path == null || path.trim().isEmpty()) path = "Download";
        path = path.replaceAll("^/+|/+$", "");
        SharedPreferences.Editor ed = getSharedPreferences("tk_prefs", MODE_PRIVATE).edit()
            .putString("folder_path", path);
        if (uriStr != null) ed.putString("folder_uri", uriStr);
        else ed.remove("folder_uri");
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
            try {
                getContentResolver().takePersistableUriPermission(uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } catch (Exception ignored) {}
            String doc = DocumentsContract.getTreeDocumentId(uri);
            String sub = (doc != null && doc.contains(":")) ? doc.split(":", 2)[1] : "Download";
            saveFolder(sub, uri.toString());
        }
    }

    public void transferToPickedFolder(long downloadId, String fileName, String treeUriStr) {
        if (treeUriStr == null || treeUriStr.isEmpty()) return;
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            ParcelFileDescriptor pfd = dm.openDownloadedFile(downloadId);
            if (pfd == null) return;

            Uri treeUri = Uri.parse(treeUriStr);
            Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri));
            String mime = fileName.endsWith(".mp3") ? "audio/mpeg" : "video/mp4";
            Uri destUri = DocumentsContract.createDocument(getContentResolver(), parentDocUri, mime, fileName);

            if (destUri != null) {
                try (InputStream in = new FileInputStream(pfd.getFileDescriptor());
                     OutputStream out = getContentResolver().openOutputStream(destUri)) {
                    byte[] buf = new byte[8192];
                    int len;
                    while ((len = in.read(buf)) > 0) out.write(buf, 0, len);
                }
                pfd.close();
                dm.remove(downloadId);
            } else {
                pfd.close();
            }
        } catch (Exception ignored) {}
    }
    public static class WebAppInterface {
        MainActivity act;
        WebAppInterface(MainActivity a) { act = a; }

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
        public String getSavedFolder() {
            return act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_path", "Download");
        }

        @JavascriptInterface
        public long downloadFile(String url, String fn) {
            try {
                String f = getSavedFolder();
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                r.setTitle(fn);
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fn);
                DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    Toast.makeText(act, "Mengunduh ke: " + f, Toast.LENGTH_SHORT).show();
                    return dm.enqueue(r);
                }
            } catch (Exception e) { Toast.makeText(act, "Gagal: " + e.getMessage(), Toast.LENGTH_SHORT).show(); }
            return -1;
        }

        @JavascriptInterface
        public String getDownloadInfo(long id) {
            if (id <= 0) return "8|0|0";
            try {
                DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
                Cursor c = dm.query(new DownloadManager.Query().setFilterById(id));
                if (c != null && c.moveToFirst()) {
                    int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    long cur = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                    long tot = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                    String title = c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE));
                    c.close();
                    if (st == 8 && title != null && !act.movedIds.contains(id)) {
                        act.movedIds.add(id);
                        String treeUri = act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_uri", "");
                        if (!treeUri.isEmpty()) {
                            new Thread(() -> act.transferToPickedFolder(id, title, treeUri)).start();
                        }
                    }
                    return st + "|" + cur + "|" + tot;
                }
                if (c != null) c.close();
            } catch (Exception ignored) {}
            return "8|0|0";
        }

        @JavascriptInterface
        public boolean deletePermanentFile(long id, String fn, String dir) {
            boolean ok = false;
            try {
                DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null && id > 0 && dm.remove(id) > 0) ok = true;
                String treeStr = act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_uri", "");
                if (!treeStr.isEmpty()) {
                    Uri treeUri = Uri.parse(treeStr);
                    String docId = DocumentsContract.getTreeDocumentId(treeUri) + "/" + fn;
                    Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                    if (DocumentsContract.deleteDocument(act.getContentResolver(), fileUri)) ok = true;
                }
                File f1 = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), fn);
                File f2 = new File(new File(Environment.getExternalStorageDirectory(), dir != null ? dir : "DCIM"), fn);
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
