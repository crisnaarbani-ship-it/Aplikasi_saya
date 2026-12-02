package com.karaoke.pro;
import android.Manifest; import android.app.Activity; import android.content.*; import android.content.pm.PackageManager; import android.media.*; import android.net.Uri; import android.os.*; import android.view.View; import android.webkit.*;
import androidx.activity.result.ActivityResultLauncher; import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat; import androidx.documentfile.provider.DocumentFile;
import com.getcapacitor.BridgeActivity;
import java.util.*;

public class MainActivity extends BridgeActivity {
    public static boolean keepAudioAlive = true;
    private ValueCallback<Uri[]> filePathCallback;
    private ActivityResultLauncher<Intent> fileChooserLauncher;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String[] perms = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            ? new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.POST_NOTIFICATIONS}
            : new String[]{Manifest.permission.RECORD_AUDIO};
        ActivityCompat.requestPermissions(this, perms, 101);

        fileChooserLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                Intent data = result.getData();
                Uri treeUri = data.getData();
                if (treeUri != null && data.getClipData() == null && treeUri.toString().contains("/tree/")) {
                    try { getContentResolver().takePersistableUriPermission(treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception e) {}
                    DocumentFile dir = DocumentFile.fromTreeUri(this, treeUri);
                    if (dir != null && dir.isDirectory()) {
                        List<Uri> uris = new ArrayList<>();
                        for (DocumentFile f : dir.listFiles()) { if (f.isFile() && f.getUri() != null) uris.add(f.getUri()); }
                        results = uris.toArray(new Uri[0]);
                    }
                } else if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount(); results = new Uri[n];
                    for (int i = 0; i < n; i++) results[i] = data.getClipData().getItemAt(i).getUri();
                } else if (treeUri != null) results = new Uri[]{treeUri};
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        });

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            wv.addJavascriptInterface(new AudioBridge(), "AndroidAudio");
            final WebChromeClient defClient = wv.getWebChromeClient();
            wv.setWebChromeClient(new WebChromeClient() {
                @Override public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                            ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.RECORD_AUDIO}, 105);
                        }
                        request.grant(request.getResources());
                    });
                }
                @Override public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                    if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                    filePathCallback = callback;
                    boolean isFolder = false;
                    if (params != null && params.getAcceptTypes() != null) {
                        for (String t : params.getAcceptTypes()) { if (t != null && t.isEmpty()) isFolder = true; }
                    }
                    try {
                        if (isFolder && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) fileChooserLauncher.launch(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE));
                        else { Intent i = params.createIntent(); i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true); fileChooserLauncher.launch(i); }
                        return true;
                    } catch (Exception e) { filePathCallback = null; return defClient != null && defClient.onShowFileChooser(webView, callback, params); }
                }
            });
        }
    }

    @Override public void onPause() { super.onPause(); if (keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) { this.bridge.getWebView().onResume(); this.bridge.getWebView().resumeTimers(); } }
    @Override public void onStop() { super.onStop(); if (keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) { this.bridge.getWebView().onResume(); this.bridge.getWebView().resumeTimers(); this.bridge.getWebView().dispatchWindowVisibilityChanged(View.VISIBLE); } }
    @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (!hasFocus && keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) this.bridge.getWebView().dispatchWindowVisibilityChanged(View.VISIBLE); }

    public class AudioBridge {
        @JavascriptInterface public void configureBackground(boolean bg, boolean notif) {
            keepAudioAlive = bg;
            Intent i = new Intent(MainActivity.this, KaraokeService.class);
            i.putExtra("showNotif", notif);
            if (bg) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(i);
                else startService(i);
            } else stopService(i);
        }

        @JavascriptInterface public void setAudioRouting(String mic, String out, boolean micOn) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            try {
                // 1. RESET TOTAL SEMUA JALUR LAMA (Jack, Speaker, & SCO)
                am.setBluetoothScoOn(false);
                am.stopBluetoothSco();
                am.setSpeakerphoneOn(false);
                try { am.setWiredHeadsetOn(false); } catch (Exception ignored) {}
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                }

                boolean useBt = "bt".equals(out) || (micOn && "bt".equals(mic));

                // 2. KHUSUS BLUETOOTH: MATIKAN JACK TOTAL & KUNCI PERANGKAT BLUETOOTH SAJA
                if (useBt) {
                    if (micOn && "bt".equals(mic)) {
                        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                        am.startBluetoothSco();
                        am.setBluetoothScoOn(true);
                    } else {
                        am.setMode(AudioManager.MODE_NORMAL);
                    }
                    am.setSpeakerphoneOn(false);
                    try { am.setWiredHeadsetOn(false); } catch (Exception ignored) {}

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                            int t = d.getType();
                            if (micOn && "bt".equals(mic) && (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET)) {
                                am.setCommunicationDevice(d); break;
                            }
                            if (!"bt".equals(mic) && "bt".equals(out) && (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO)) {
                                am.setCommunicationDevice(d); break;
                            }
                        }
                    }
                    return;
                }

                // 3. NON-BLUETOOTH (KHUSUS JACK KABEL ATAU SPEAKER HP)
                if (micOn || "speaker".equals(out) || "jack".equals(out)) {
                    am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                } else {
                    am.setMode(AudioManager.MODE_NORMAL);
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                        int t = d.getType();
                        if ("speaker".equals(out) && t == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            am.setCommunicationDevice(d); break;
                        }
                        if ("jack".equals(out) && (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET)) {
                            am.setCommunicationDevice(d); break;
                        }
                    }
                }
                am.setSpeakerphoneOn("speaker".equals(out));
            } catch (Exception e) {}
        }
    }
}