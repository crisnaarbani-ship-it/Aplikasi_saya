package com.rf.analyzer;
import android.media.*;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.telephony.*;
import android.view.View;
import android.webkit.*;
import org.json.*;
import java.util.List;

public class MainActivity extends Activity {
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        );
        requestPermissions(new String[]{
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.READ_PHONE_STATE, Manifest.permission.RECORD_AUDIO
        }, 1);

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        webView.addJavascriptInterface(new RFBridge(), "AndroidRF");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 2);
                    }
                    request.grant(request.getResources());
                });
            }
            @Override
            public boolean onShowFileChooser(WebView wv, ValueCallback<Uri[]> cb, FileChooserParams params) {
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.setType("image/*");
                startActivityForResult(i, 100);
                return true;
            }
        });
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == 100 && fileCallback != null) {
            fileCallback.onReceiveValue(res == RESULT_OK && data != null ? new Uri[]{data.getData()} : null);
            fileCallback = null;
        }
    }

    public class RFBridge {
        @JavascriptInterface
        public String saveFile(String fileName, String content) {
            try {
                byte[] outBytes;
                String mime;
                if (fileName.endsWith(".pdf")) {
                    mime = "application/pdf";
                    android.graphics.pdf.PdfDocument doc = new android.graphics.pdf.PdfDocument();
                    android.graphics.pdf.PdfDocument.PageInfo info = new android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, 1).create();
                    android.graphics.pdf.PdfDocument.Page page = doc.startPage(info);
                    android.graphics.Canvas cv = page.getCanvas();
                    android.graphics.Paint p = new android.graphics.Paint();

                    // Header Kotak Gelap & Logo H+
                    p.setColor(0xFF0F172A);
                    cv.drawRect(30, 30, 565, 95, p);
                    p.setColor(0xFF0284C7);
                    cv.drawRoundRect(42, 40, 92, 85, 8, 8, p);
                    p.setColor(0xFF4ADE80);
                    p.setTextSize(20);
                    p.setFakeBoldText(true);
                    cv.drawText("H+", 53, 70, p);

                    // Judul Kop Laporan
                    p.setColor(0xFFFFFFFF);
                    p.setTextSize(14);
                    cv.drawText("LAPORAN SURVEI TEKNIS JARINGAN & SINYAL RF", 105, 60, p);
                    p.setColor(0xFF38BDF8);
                    p.setTextSize(10);
                    p.setFakeBoldText(false);
                    cv.drawText("RF SIGNAL ANALYZER PRO  -  FIELD ENGINEERING REPORT", 105, 78, p);

                    // Isi Teks Laporan Terstruktur (Bagian I - V)
                    int y = 122;
                    String tglSurvei = "";
                    String[] lines = content.split("\n");
                    for (int i = 0; i != lines.length; i++) {
                        String line = lines[i];
                        if (line.startsWith("Dicetak pada:")) tglSurvei = line.replace("Dicetak pada: ", "");
                        if (line.startsWith("Teknisi") || line.startsWith("---")) continue;
                        if (y > 700) break;
                        if (line.startsWith("I.") || line.startsWith("II.") || line.startsWith("III.") || line.startsWith("IV.") || line.startsWith("V.")) {
                            y += 10;
                            p.setColor(0xFF0284C7);
                            p.setTextSize(11);
                            p.setFakeBoldText(true);
                            cv.drawText(line, 35, y, p);
                            y += 4;
                            cv.drawLine(35, y, 560, y, p);
                            y += 14;
                        } else {
                            p.setColor(0xFF1E293B);
                            p.setTextSize(9.5f);
                            p.setFakeBoldText(false);
                            cv.drawText(line, 38, y, p);
                            y += 14;
                        }
                    }

                    // Kolom Tanda Tangan Resmi di Pojok Kanan Paling Bawah Halaman
                    p.setColor(0xFF94A3B8);
                    cv.drawLine(35, 718, 560, 718, p);
                    p.setColor(0xFF1E293B);
                    p.setTextSize(9.5f);
                    p.setFakeBoldText(false);
                    cv.drawText("Seruyan, " + tglSurvei, 360, 738, p);
                    cv.drawText("Mengetahui / Teknisi Lapangan,", 360, 753, p);
                    p.setFakeBoldText(true);
                    cv.drawText("( ___________________________ )", 360, 805, p);

                    doc.finishPage(page);
                    java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
                    doc.writeTo(baos);
                    doc.close();
                    outBytes = baos.toByteArray();
                } else {
                    mime = "text/csv";
                    outBytes = content.getBytes("UTF-8");
                }

                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, fileName);
                    cv.put(android.provider.MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(android.provider.MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/RF_Analyzer");
                    android.net.Uri uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri != null) {
                        java.io.OutputStream os = getContentResolver().openOutputStream(uri);
                        os.write(outBytes); os.close();
                        return "Download/RF_Analyzer/" + fileName;
                    }
                }
                java.io.File dir = new java.io.File(getExternalFilesDir(null), "RF_Analyzer");
                if (!dir.exists()) dir.mkdirs();
                java.io.File file = new java.io.File(dir, fileName);
                java.io.FileOutputStream fos = new java.io.FileOutputStream(file);
                fos.write(outBytes); fos.close();
                return file.getAbsolutePath();
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        }

        @JavascriptInterface
        @SuppressLint("MissingPermission")
        public String getMicSpectrum() {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 2));
                return "PERM";
            }
            try {
                int rate = 8000;
                int minBuf = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
                AudioRecord rec = new AudioRecord(MediaRecorder.AudioSource.MIC, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minBuf, 1024));
                short[] buf = new short[512];
                rec.startRecording();
                int read = rec.read(buf, 0, buf.length);
                rec.stop();
                rec.release();
                if (read <= 0) return "ERR";
                int zc = 0;
                int[] bands = new int[32];
                for (int i = 1; i != read; i++) {
                    if ((buf[i - 1] >= 0 && buf[i] < 0) || (buf[i - 1] < 0 && buf[i] >= 0)) zc++;
                    int bIdx = (i * 32) / read;
                    int amp = Math.abs((int) buf[i]) / 120;
                    if (amp > bands[bIdx]) bands[bIdx] = Math.min(255, amp);
                }
                int domHz = Math.round((zc * rate) / (2.0f * read));
                StringBuilder sb = new StringBuilder();
                sb.append(domHz).append("|");
                for (int i = 0; i != 32; i++) {
                    if (i != 0) sb.append(",");
                    sb.append(bands[i]);
                }
                return sb.toString();
            } catch (Exception e) {
                return "ERR";
            }
        }

        @JavascriptInterface
        @SuppressLint("MissingPermission")
        public String scanAll() {
            JSONObject out = new JSONObject();
            JSONArray wArr = new JSONArray();
            JSONArray cArr = new JSONArray();
            JSONObject gps = new JSONObject();

            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                try { wm.startScan(); } catch (Exception ignored) {}
                WifiInfo aw = wm.getConnectionInfo();
                String cb = (aw != null && aw.getBSSID() != null) ? aw.getBSSID() : "";
                int spd = aw != null ? aw.getLinkSpeed() : 0;
                List<ScanResult> wList = wm.getScanResults();
                if (wList != null) {
                    int wMax = Math.min(wList.size(), 15);
                    for (int i = 0; i != wMax; i++) {
                        ScanResult sr = wList.get(i);
                        String bssid = sr.BSSID != null ? sr.BSSID : ("mac_" + i);
                        boolean isConn = !cb.isEmpty() && cb.equalsIgnoreCase(bssid);
                        JSONObject o = new JSONObject();
                        o.put("ssid", sr.SSID.isEmpty() ? "Hidden_WiFi" : sr.SSID);
                        o.put("bssid", bssid);
                        o.put("rssi", sr.level);
                        o.put("freq", sr.frequency);
                        o.put("dist", calcDist(sr.level, sr.frequency));
                        o.put("connected", isConn);
                        o.put("speed", isConn ? spd : 0);
                        wArr.put(o);
                    }
                }
            } catch (Exception ignored) {}

            try {
                TelephonyManager tm = (TelephonyManager) getSystemService(Context.TELEPHONY_SERVICE);
                if (Build.VERSION.SDK_INT >= 29) {
                    try { tm.requestCellInfoUpdate(getMainExecutor(), new TelephonyManager.CellInfoCallback() { @Override public void onCellInfo(List<CellInfo> l) {} }); } catch (Exception ignored) {}
                }
                String op = tm.getNetworkOperatorName();
                List<CellInfo> cList = tm.getAllCellInfo();
                if (cList != null) {
                    int cMax = Math.min(cList.size(), 8);
                    for (int i = 0; i != cMax; i++) {
                        CellInfo ci = cList.get(i);
                        JSONObject o = new JSONObject();
                        int dbm = -110;
                        String type = "CELL", id = String.valueOf(i);
                        if (ci instanceof CellInfoLte) {
                            type = "4G LTE";
                            dbm = ((CellInfoLte) ci).getCellSignalStrength().getRsrp();
                            id = String.valueOf(((CellInfoLte) ci).getCellIdentity().getPci());
                        } else if (Build.VERSION.SDK_INT >= 29 && ci instanceof CellInfoNr) {
                            type = "5G NR";
                            dbm = ((CellInfoNr) ci).getCellSignalStrength().getDbm();
                        } else if (ci instanceof CellInfoWcdma) {
                            type = "3G";
                            dbm = ((CellInfoWcdma) ci).getCellSignalStrength().getDbm();
                        } else if (ci instanceof CellInfoGsm) {
                            type = "2G";
                            dbm = ((CellInfoGsm) ci).getCellSignalStrength().getDbm();
                        }
                        o.put("uid", type + "_" + id + "_" + i);
                        o.put("type", type);
                        o.put("id", id);
                        o.put("op", op != null ? op : "Seluler");
                        o.put("dbm", dbm);
                        o.put("dist", calcDist(dbm, 1800));
                        o.put("connected", ci.isRegistered());
                        cArr.put(o);
                    }
                }
            } catch (Exception ignored) {}

            try {
                LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                Location loc = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER);
                if (loc == null) loc = lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
                gps.put("lat", loc != null ? loc.getLatitude() : -2.43238);
                gps.put("lon", loc != null ? loc.getLongitude() : 112.30493);
                gps.put("alt", loc != null ? Math.round(loc.getAltitude()) : 74);
                out.put("wifi", wArr);
                out.put("cell", cArr);
                out.put("gps", gps);
            } catch (Exception ignored) {}
            return out.toString();
        }

        private int calcDist(int rssi, int freq) {
            double exp = (27.55 - (20.0 * Math.log10(Math.max(freq, 100))) + Math.abs(rssi)) / 20.0;
            return Math.max(1, (int) Math.round(Math.pow(10.0, exp)));
        }
    }
}
