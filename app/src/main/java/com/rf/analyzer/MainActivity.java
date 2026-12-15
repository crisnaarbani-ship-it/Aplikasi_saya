package com.rf.analyzer;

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
            Manifest.permission.READ_PHONE_STATE
        }, 1);

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        webView.addJavascriptInterface(new RFBridge(), "AndroidRF");
        webView.setWebChromeClient(new WebChromeClient() {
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
        @SuppressLint("MissingPermission")
        public String scanAll() {
            JSONObject out = new JSONObject();
            JSONArray wArr = new JSONArray();
            JSONArray cArr = new JSONArray();
            JSONObject gps = new JSONObject();

            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                try {
                    out.put("wifi", wArr);
                    out.put("cell", cArr);
                    out.put("err", "Izin Lokasi HP belum diizinkan");
                } catch (Exception ignored) {}
                return out.toString();
            }

            // 1. Scan Wi-Fi (Terpisah agar tidak memblokir BTS)
            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                try { wm.startScan(); } catch (Exception ignored) {}
                WifiInfo activeWifi = wm.getConnectionInfo();
                String connBssid = (activeWifi != null && activeWifi.getBSSID() != null) ? activeWifi.getBSSID() : "";
                int linkSpeed = activeWifi != null ? activeWifi.getLinkSpeed() : 0;

                List<ScanResult> wList = wm.getScanResults();
                if (wList != null) {
                    for (int i = 0; i < Math.min(wList.size(), 15); i++) {
                        ScanResult sr = wList.get(i);
                        String bssid = sr.BSSID != null ? sr.BSSID : ("mac_" + i);
                        boolean isConn = !connBssid.isEmpty() && connBssid.equalsIgnoreCase(bssid);
                        JSONObject o = new JSONObject();
                        o.put("ssid", sr.SSID.isEmpty() ? "<Hidden>" : sr.SSID);
                        o.put("bssid", bssid);
                        o.put("rssi", sr.level);
                        o.put("freq", sr.frequency);
                        o.put("dist", calcDist(sr.level, sr.frequency));
                        o.put("connected", isConn);
                        o.put("speed", isConn ? linkSpeed : 0);
                        wArr.put(o);
                    }
                }
            } catch (Exception ignored) {}

            // 2. Scan BTS Seluler (Terpisah)
            try {
                TelephonyManager tm = (TelephonyManager) getSystemService(Context.TELEPHONY_SERVICE);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        tm.requestCellInfoUpdate(getMainExecutor(), new TelephonyManager.CellInfoCallback() {
                            @Override public void onCellInfo(List<CellInfo> cellInfo) {}
                        });
                    } catch (Exception ignored) {}
                }
                String opName = tm.getNetworkOperatorName();
                List<CellInfo> cList = tm.getAllCellInfo();
                if (cList != null) {
                    for (int i = 0; i = Build.VERSION_CODES.Q && ci instanceof CellInfoNr) {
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
                        o.put("op", opName != null ? opName : "Seluler");
                        o.put("dbm", dbm);
                        o.put("dist", calcDist(dbm, 1800));
                        o.put("connected", ci.isRegistered());
                        cArr.put(o);
                    }
                }
            } catch (Exception ignored) {}

            // 3. Lokasi GPS Perangkat
            try {
                LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                Location loc = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER);
                if (loc == null) loc = lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
                gps.put("lat", loc != null ? loc.getLatitude() : -2.43238);
                gps.put("lon", loc != null ? loc.getLongitude() : 112.30493);
                gps.put("alt", loc != null ? Math.round(loc.getAltitude()) : 74);
            } catch (Exception ignored) {}

            try {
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
