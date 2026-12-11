package com.crisna.wifivoucher;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.VpnService;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import org.json.JSONArray;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;

public class MainActivity extends Activity {
    private WebView webView;
    private VoucherStore store;
    private AutoHotspotManager autoHotspot;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = new VoucherStore(this);
        autoHotspot = new AutoHotspotManager(this);

        // Minta izin lokasi/nearby WiFi & notifikasi agar Auto-Hotspot berjalan mulus
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{
                Manifest.permission.POST_NOTIFICATIONS,
                Manifest.permission.NEARBY_WIFI_DEVICES,
                Manifest.permission.ACCESS_FINE_LOCATION
            }, 200);
        } else if (Build.VERSION.SDK_INT >= 23) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION}, 200);
        }

        // Otomatis nyalakan Server Voucher & Pemancar Hotspot saat aplikasi dibuka
        Intent svc = new Intent(this, VoucherProxyService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);
        else startService(svc);
        autoHotspot.startAutoHotspot();

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidApp");
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);
    }

    public class AndroidBridge {
        @JavascriptInterface
        public void startVoucherServer() {
            Intent svc = new Intent(MainActivity.this, VoucherProxyService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);
            else startService(svc);
            autoHotspot.startAutoHotspot();
        }

        @JavascriptInterface
        public void stopVoucherServer() {
            stopService(new Intent(MainActivity.this, VoucherProxyService.class));
            autoHotspot.stopAutoHotspot();
        }

        @JavascriptInterface
        public String getHotspotCredentials() {
            return AutoHotspotManager.activeSsid + " | Pass: " + AutoHotspotManager.activePass;
        }

        @JavascriptInterface
        public String getLiveLogsJson() {
            JSONArray arr = new JSONArray();
            synchronized (VoucherProxyService.liveLogs) {
                for (String s : VoucherProxyService.liveLogs) arr.put(s);
            }
            return arr.toString();
        }

        @JavascriptInterface
        public void openHotspotSettings() {
            try { startActivity(new Intent(Settings.ACTION_WIRELESS_SETTINGS)); }
            catch (Exception e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
        }

        @JavascriptInterface
        public void openWifiSettings() { startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS)); }

        @JavascriptInterface
        public String getDeviceIpAddress() {
            try {
                for (NetworkInterface intf : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    for (InetAddress addr : Collections.list(intf.getInetAddresses())) {
                        if (!addr.isLoopbackAddress() && addr instanceof Inet4Address) {
                            String ip = addr.getHostAddress();
                            if (ip != null && (ip.startsWith("192.168.") || ip.startsWith("10."))) return ip;
                        }
                    }
                }
            } catch (Exception ignored) {}
            return "192.168.49.1";
        }

        @JavascriptInterface
        public void createVoucher(String code, int minutes, String profile) { store.addVoucher(code, minutes, profile); }

        @JavascriptInterface
        public void deleteVoucher(String code) {
            store.deleteVoucher(code);
            startService(new Intent(MainActivity.this, LocalVpnService.class));
        }

        @JavascriptInterface
        public void addBlockedWebsite(String domain) { store.addBlockedDomain(domain); }

        @JavascriptInterface
        public void removeBlockedWebsite(String domain) { store.removeBlockedDomain(domain); }

        @JavascriptInterface
        public void saveAppSettings(String title, int port, String adminPass, String allowedApps, boolean autoStart) {
            store.saveSettings(title, port, adminPass, allowedApps, autoStart);
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "Pengaturan Tersimpan!", Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void resetAppSettings() {
            store.resetAll();
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "Pengaturan Direset", Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public String getAllData() { return store.getDashboardDataJson(); }

        @JavascriptInterface
        public boolean isServerRunning() { return VoucherProxyService.isRunning; }

        @JavascriptInterface
        public void toggleLocalFirewall(boolean enable, String allowedApps) {
            if (enable) {
                Intent vpnIntent = VpnService.prepare(MainActivity.this);
                if (vpnIntent != null) startActivityForResult(vpnIntent, 100);
                else {
                    Intent svc = new Intent(MainActivity.this, LocalVpnService.class);
                    startService(svc);
                }
            } else {
                Intent svc = new Intent(MainActivity.this, LocalVpnService.class);
                svc.setAction("UNLOCK_INTERNET");
                startService(svc);
            }
        }
    }
}
