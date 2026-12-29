package com.custom.tiktokdl;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.File;

public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        webView.addJavascriptInterface(new WebAppInterface(this), "AndroidBridge");
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);
    }

    public static class WebAppInterface {
        Context mContext;
        WebAppInterface(Context c) { mContext = c; }

        @JavascriptInterface
        public long downloadFile(String url, String fileName) {
            try {
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setTitle(fileName);
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                DownloadManager dm = (DownloadManager) mContext.getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    Toast.makeText(mContext, "Mengunduh: " + fileName, Toast.LENGTH_SHORT).show();
                    return dm.enqueue(req);
                }
            } catch (Exception e) {
                Toast.makeText(mContext, "Gagal: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
            return -1;
        }

        @JavascriptInterface
        public String getDownloadInfo(long downloadId) {
            if (downloadId <= 0) return "8|0|0";
            try {
                DownloadManager dm = (DownloadManager) mContext.getSystemService(Context.DOWNLOAD_SERVICE);
                DownloadManager.Query q = new DownloadManager.Query();
                q.setFilterById(downloadId);
                Cursor c = dm.query(q);
                if (c != null && c.moveToFirst()) {
                    int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    long cur = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                    long tot = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                    c.close();
                    return st + "|" + cur + "|" + tot;
                }
                if (c != null) c.close();
            } catch (Exception ignored) {}
            return "8|0|0";
        }

        @JavascriptInterface
        public boolean deletePermanentFile(long downloadId, String fileName) {
            boolean removed = false;
            try {
                DownloadManager dm = (DownloadManager) mContext.getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null && downloadId > 0) {
                    if (dm.remove(downloadId) > 0) removed = true;
                }
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                File f = new File(dir, fileName);
                if (f.exists() && f.delete()) removed = true;
            } catch (Exception ignored) {}
            return removed;
        }

        @JavascriptInterface
        public void openFileLocation() {
            try {
                Intent i = new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                mContext.startActivity(i);
            } catch (Exception e) {
                Toast.makeText(mContext, "File tersimpan di folder Download", Toast.LENGTH_SHORT).show();
            }
        }
    }
}
