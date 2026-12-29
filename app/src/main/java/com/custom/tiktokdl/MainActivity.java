package com.custom.tiktokdl;

import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.webkit.*;
import android.widget.*;
import java.io.File;

public class MainActivity extends Activity {
    private WebView webView;
    private static final int REQ_FOLDER = 1001;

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

    public void saveFolder(String path) {
        if (path == null || path.trim().isEmpty()) path = "Download";
        path = path.replaceAll("^/+|/+$", "");
        getSharedPreferences("tk_prefs", MODE_PRIVATE).edit().putString("folder_path", path).apply();
        final String fp = path;
        runOnUiThread(() -> {
            Toast.makeText(this, "Folder: " + fp, Toast.LENGTH_SHORT).show();
            if (webView != null) webView.evaluateJavascript("if(window.updateFolderLabel)updateFolderLabel();", null);
        });
    }

    public void showFolderDialog() {
        runOnUiThread(() -> {
            final String[] list = {"Download", "Download/TikTok", "Movies/TikTok", "Music/TikTok", "Ketik Nama Subfolder..."};
            new AlertDialog.Builder(this).setTitle("Pilih Folder Download").setItems(list, (d, w) -> {
                if (w < 4) saveFolder(list[w]);
                else {
                    final EditText ed = new EditText(this);
                    ed.setHint("Download/TikTok");
                    new AlertDialog.Builder(this).setTitle("Nama Folder").setView(ed)
                        .setPositiveButton("Simpan", (d2, w2) -> saveFolder(ed.getText().toString())).show();
                }
            }).show();
        });
    }
    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_FOLDER && res == RESULT_OK && data != null && data.getData() != null) {
            String doc = DocumentsContract.getTreeDocumentId(data.getData());
            saveFolder((doc != null && doc.contains(":")) ? doc.split(":", 2)[1] : "Download");
        }
    }

    public static class WebAppInterface {
        MainActivity act;
        WebAppInterface(MainActivity a) { act = a; }

        @JavascriptInterface
        public void pickDownloadFolder() {
            act.runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                    act.startActivityForResult(i, REQ_FOLDER);
                } catch (Exception e) { act.showFolderDialog(); }
            });
        }

        @JavascriptInterface
        public String getSavedFolder() {
            return act.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_path", "Download");
        }

        @JavascriptInterface
        public long downloadFile(String url, String fn) {
            try {
                String f = getSavedFolder(), base = Environment.DIRECTORY_DOWNLOADS, rel = fn;
                if (f.startsWith("Download/")) rel = f.substring(9) + "/" + fn;
                else if (f.equalsIgnoreCase("Movies")) base = Environment.DIRECTORY_MOVIES;
                else if (f.startsWith("Movies/")) { base = Environment.DIRECTORY_MOVIES; rel = f.substring(7) + "/" + fn; }
                else if (!f.equalsIgnoreCase("Download")) rel = f + "/" + fn;

                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                r.setTitle(fn);
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(base, rel);
                DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) { Toast.makeText(act, "Mengunduh ke " + f, Toast.LENGTH_SHORT).show(); return dm.enqueue(r); }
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
                    String res = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) + "|"
                        + c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)) + "|"
                        + c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                    c.close(); return res;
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
                String sub = (dir != null && !dir.isEmpty()) ? dir : "Download";
                File f1 = new File(new File(Environment.getExternalStorageDirectory(), sub), fn);
                File f2 = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), fn);
                if (f1.exists() && f1.delete()) ok = true;
                if (f2.exists() && f2.delete()) ok = true;
            } catch (Exception ignored) {}
            return ok;
        }

        @JavascriptInterface
        public void openFileLocation() {
            try { act.startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (Exception e) { Toast.makeText(act, "Cek folder Download di File Manager", Toast.LENGTH_SHORT).show(); }
        }
    }
}
