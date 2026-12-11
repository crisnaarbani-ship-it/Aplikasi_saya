package com.wifivoucher.pro;

import android.app.Activity;
import android.content.Intent;
import android.net.VpnService;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private WebView webView;
    private VoucherStore store;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = new VoucherStore(this);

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
            startService(new Intent(MainActivity.this, VoucherProxyService.class));
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "Server Voucher Aktif di Port 8888", Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void stopVoucherServer() {
            stopService(new Intent(MainActivity.this, VoucherProxyService.class));
        }

        @JavascriptInterface
        public void createVoucher(String code, int minutes, String profile) {
            store.addVoucher(code, minutes, profile);
        }

        @JavascriptInterface
        public void deleteVoucher(String code) {
            store.deleteVoucher(code);
        }

        @JavascriptInterface
        public void addBlockedWebsite(String domain) {
            store.addBlockedDomain(domain);
        }

        @JavascriptInterface
        public String getAllData() {
            return store.getDashboardDataJson();
        }

        @JavascriptInterface
        public void toggleLocalFirewall(boolean enable, String allowedApps) {
            if (enable) {
                Intent vpnIntent = VpnService.prepare(MainActivity.this);
                if (vpnIntent != null) {
                    startActivityForResult(vpnIntent, 100);
                } else {
                    Intent svc = new Intent(MainActivity.this, LocalVpnService.class);
                    svc.putExtra("BLOCKED_APPS", allowedApps);
                    startService(svc);
                }
            } else {
                Intent svc = new Intent(MainActivity.this, LocalVpnService.class);
                svc.setAction("STOP");
                startService(svc);
            }
        }
    }
}
