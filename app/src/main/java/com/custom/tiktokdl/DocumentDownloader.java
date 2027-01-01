package com.custom.tiktokdl;

import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Environment;
import android.provider.DocumentsContract;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ConcurrentHashMap;

public class DocumentDownloader {
    public static String getMimeType(String fileName) {
        String low = fileName.toLowerCase();
        if (low.endsWith(".pdf")) return "application/pdf";
        if (low.endsWith(".doc")) return "application/msword";
        if (low.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if (low.endsWith(".xls")) return "application/vnd.ms-excel";
        if (low.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if (low.endsWith(".ppt")) return "application/vnd.ms-powerpoint";
        if (low.endsWith(".pptx")) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
        if (low.endsWith(".zip")) return "application/zip";
        if (low.endsWith(".rar")) return "application/x-rar-compressed";
        if (low.endsWith(".txt")) return "text/plain";
        if (low.endsWith(".csv")) return "text/csv";
        if (low.endsWith(".epub")) return "application/epub+zip";
        return "application/octet-stream";
    }

    public static void download(Context ctx, String taskId, String rawUrl, String outName, ConcurrentHashMap<String, String> progressMap) {
        progressMap.put(taskId, "0|0|Menghubungkan dokumen...");
        new Thread(() -> {
            File tmpDir = new File(ctx.getCacheDir(), "doc_" + taskId);
            if (!tmpDir.exists()) tmpDir.mkdirs();
            try {
                String curUrl = rawUrl.trim();
                String gdPrefix = new String(android.util.Base64.decode("aHR0cHM6Ly9kcml2ZS5nb29nbGUuY29tL2ZpbGUvZC8=", 0));
                if (curUrl.startsWith(gdPrefix)) {
                    String id = curUrl.substring(gdPrefix.length()).split("/")[0];
                    curUrl = new String(android.util.Base64.decode("aHR0cHM6Ly9kcml2ZS5nb29nbGUuY29tL3VjP2V4cG9ydD1kb3dubG9hZCZpZD0=", 0)) + id;
                }

                HttpURLConnection c = null;
                for (int i = 0; i < 6; i++) {
                    c = (HttpURLConnection) new URL(curUrl).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36");
                    c.setRequestProperty("Accept", "*/*");
                    c.setConnectTimeout(12000);
                    c.setReadTimeout(25000);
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

                int tot = c.getContentLength();
                File outTmp = new File(tmpDir, outName);
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(outTmp)) {
                    byte[] buf = new byte[8192];
                    int len;
                    long cur = 0;
                    int lastP = -1;
                    while ((len = in.read(buf)) > 0) {
                        out.write(buf, 0, len);
                        cur += len;
                        int pct = tot > 0 ? (int) ((cur * 98L) / tot) : 50;
                        if (pct != lastP) {
                            lastP = pct;
                            String mb = tot > 0 ? String.format("%.1f/%.1f MB", cur / 1048576.0, tot / 1048576.0) : String.format("%.1f MB", cur / 1048576.0);
                            progressMap.put(taskId, "0|" + pct + "|Mengunduh " + pct + "% (" + mb + ")");
                        }
                    }
                    out.flush();
                }

                if (outTmp.length() == 0) throw new Exception("File kosong");
                saveToTargetFolder(ctx, outTmp, outName);
                tmpDir.delete();
                progressMap.put(taskId, "1|100|Selesai");
            } catch (Exception e) {
                progressMap.put(taskId, "2|0|Gagal: " + (e.getMessage() != null ? e.getMessage() : "Error"));
            }
        }).start();
    }

    private static void saveToTargetFolder(Context ctx, File src, String outName) throws Exception {
        String mime = getMimeType(outName);
        String treeStr = ctx.getSharedPreferences("tk_prefs", Context.MODE_PRIVATE).getString("folder_uri", "");
        if (!treeStr.isEmpty()) {
            try {
                Uri treeUri = Uri.parse(treeStr);
                Uri parentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri));
                Uri destUri = DocumentsContract.createDocument(ctx.getContentResolver(), parentUri, mime, outName);
                if (destUri != null) {
                    try (InputStream in = new FileInputStream(src); OutputStream out = ctx.getContentResolver().openOutputStream(destUri)) {
                        byte[] buf = new byte[8192];
                        int len;
                        while ((len = in.read(buf)) > 0) out.write(buf, 0, len);
                        out.flush();
                    }
                    src.delete();
                    MediaScannerConnection.scanFile(ctx, new String[]{Environment.getExternalStorageDirectory().getPath()}, null, null);
                    return;
                }
            } catch (Exception ignored) {}
        }
        File pubDl = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!pubDl.exists()) pubDl.mkdirs();
        File dest = new File(pubDl, outName);
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) > 0) out.write(buf, 0, len);
            out.flush();
        }
        src.delete();
        MediaScannerConnection.scanFile(ctx, new String[]{dest.getAbsolutePath()}, null, null);
    }
}
