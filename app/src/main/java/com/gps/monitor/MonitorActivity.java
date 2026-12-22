package com.gps.monitor;
import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.telephony.SmsManager;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;

public class MonitorActivity extends Activity {
    private SharedPreferences p;
    private WebView wv;
    private BroadcastReceiver smsRx;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(128);
        getWindow().getDecorView().setSystemUiVisibility(5894);
        p = getSharedPreferences("MPrefs", MODE_PRIVATE);
        if (Build.VERSION.SDK_INT >= 23) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.SEND_SMS, Manifest.permission.RECEIVE_SMS}, 1);
        }

        wv = new WebView(this);
        WebSettings ws = wv.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        wv.setWebChromeClient(new WebChromeClient());
        wv.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (url.startsWith("https://androidplatform.net")) {
                    String path = url.replace("https://androidplatform.net", "");
                    try {
                        String mime = path.endsWith(".js") ? "application/javascript" : (path.endsWith(".css") ? "text/css" : "text/html");
                        return new WebResourceResponse(mime, "UTF-8", getAssets().open(path));
                    } catch (Exception e) {}
                }
                return super.shouldInterceptRequest(view, req);
            }
        });
        wv.addJavascriptInterface(new Bridge(), "AndroidApp");
        setContentView(wv);

        smsRx = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                Bundle ex = i.getExtras(); if (ex == null) return;
                Object[] pdus = (Object[]) ex.get("pdus"); if (pdus == null) return;
                for (Object pd : pdus) {
                    String m = android.telephony.SmsMessage.createFromPdu((byte[]) pd).getMessageBody();
                    if (m != null && m.startsWith("GPS:")) {
                        String[] pt = m.substring(4).split("\\|"); String[] ll = pt[0].split(",");
                        String sp = pt.length>1?pt[1].replace("SPD:",""):"0", bt = pt.length>2?pt[2].replace("BAT:",""):"0";
                        runOnUiThread(() -> wv.evaluateJavascript("onSmsLoc("+ll[0]+","+ll[1]+","+sp+","+bt+")", null));
                    }
                }
            }
        };
        registerReceiver(smsRx, new IntentFilter("android.provider.Telephony.SMS_RECEIVED"));
        wv.loadUrl("https://androidplatform.net");
    }

    @Override protected void onDestroy() { super.onDestroy(); if (smsRx != null) unregisterReceiver(smsRx); }

    public class Bridge {
        @JavascriptInterface public void saveCfg(String id, String md, String ip, String ph) {
            p.edit().putString("id",id).putString("md",md).putString("ip",ip).putString("ph",ph).apply();
            runOnUiThread(()->Toast.makeText(MonitorActivity.this,"Pengaturan Disimpan",Toast.LENGTH_SHORT).show());
        }
        @JavascriptInterface public void reqSms(String ph) {
            if(ph!=null && !ph.isEmpty()) try{ SmsManager.getDefault().sendTextMessage(ph,null,"LOKASI",null,null); runOnUiThread(()->Toast.makeText(MonitorActivity.this,"SMS Terkirim",Toast.LENGTH_SHORT).show()); }catch(Exception e){}
        }
        @JavascriptInterface public void gmaps(double la, double ln) {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("geo:"+la+","+ln+"?q="+la+","+ln)));
        }
    }
}
