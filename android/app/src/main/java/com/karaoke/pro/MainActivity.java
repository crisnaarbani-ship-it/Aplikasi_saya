package com.karaoke.pro;
import android.media.projection.*;
import android.Manifest; import android.app.Activity; import android.content.*; import android.content.pm.PackageManager; import android.media.*; import android.net.Uri; import android.os.*; import android.view.View; import android.webkit.*;
import androidx.activity.result.ActivityResultLauncher; import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat; import androidx.documentfile.provider.DocumentFile;
import com.getcapacitor.BridgeActivity;
import java.util.*;

public class MainActivity extends BridgeActivity {
    private InternalAudioCapture internalCapture = new InternalAudioCapture();
    private ActivityResultLauncher<Intent> capturePermLauncher;
    private MediaProjection activeProjection;
    public static boolean keepAudioAlive = true;
    private NativeMicEngine nativeMic = new NativeMicEngine();
    private int lockedInputDeviceId = -1;
    private int lockedOutputDeviceId = -1;
    private String lockedMicRoute = "hp";
    private String lockedOutRoute = "bt";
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
            AudioManager amInit = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (amInit != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                amInit.registerAudioDeviceCallback(new AudioDeviceCallback() {
                    @Override public void onAudioDevicesAdded(AudioDeviceInfo[] added) {
                        runOnUiThread(() -> wv.evaluateJavascript("if(window.refreshDetectedMics)window.refreshDetectedMics();if(window.refreshDetectedOutputs)window.refreshDetectedOutputs();", null));
                    }
                    @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) {
                        runOnUiThread(() -> wv.evaluateJavascript("if(window.refreshDetectedMics)window.refreshDetectedMics();if(window.refreshDetectedOutputs)window.refreshDetectedOutputs();", null));
                    }
                }, null);
            }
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

    @Override public void onDestroy() { nativeMic.stop(); super.onDestroy(); }
    @Override public void onPause() { super.onPause(); if (keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) { this.bridge.getWebView().onResume(); this.bridge.getWebView().resumeTimers(); } }
    @Override public void onStop() { super.onStop(); if (keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) { this.bridge.getWebView().onResume(); this.bridge.getWebView().resumeTimers(); this.bridge.getWebView().dispatchWindowVisibilityChanged(View.VISIBLE); } }
    @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (!hasFocus && keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) this.bridge.getWebView().dispatchWindowVisibilityChanged(View.VISIBLE); }

    public class AudioBridge {
        @JavascriptInterface public void setStudioVocalFx(float gate, float comp, float warmth, boolean antiFb, String vChar) { nativeMic.setStudioVocalFx(gate, comp, warmth, antiFb, vChar); }

        @JavascriptInterface public void startMixRecord(String trackUri, double currentSec) {
            runOnUiThread(() -> {
                java.io.File pcm = internalCapture.prepareMicPcm(MainActivity.this, trackUri, currentSec);
                nativeMic.startRecordingToFile(pcm);
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().evaluateJavascript("if(window.onInternalRecStarted)window.onInternalRecStarted();", null);
                }
            });
        }

        @JavascriptInterface public void setInternalRecordPaused(boolean p) {
            nativeMic.setRecordingPaused(p);
        }

        @JavascriptInterface public void stopMixRecordAndSave(String titleName, float musicVol) {
            nativeMic.stopRecordingToFile();
            new Thread(() -> {
                String res = internalCapture.mixAndSaveToPublicMusic(titleName, musicVol);
                runOnUiThread(() -> {
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().evaluateJavascript("if(window.onInternalRecFinished)window.onInternalRecFinished('" + res.replace("'", "") + "');", null);
                    }
                });
            }).start();
        }


        

        

        

        

        @JavascriptInterface public void startNativeMic(float vol, float echo, boolean ncOn, float ncLvl) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            applyLockedState(am);
            nativeMic.setParams(vol, echo, ncOn, ncLvl);
            nativeMic.start(MainActivity.this);
        }

        @JavascriptInterface public void stopNativeMic() {
            nativeMic.stop();
        }

        @JavascriptInterface public void updateNativeMicParams(float vol, float echo, boolean ncOn, float ncLvl) {
            nativeMic.setParams(vol, echo, ncOn, ncLvl);
        }

        @JavascriptInterface public void configureBackground(boolean bg, boolean notif) {
            keepAudioAlive = bg;
            Intent i = new Intent(MainActivity.this, KaraokeService.class);
            i.putExtra("showNotif", notif);
            if (bg) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(i);
                else startService(i);
            } else stopService(i);
        }

        private void resetAllAudioRoutes(AudioManager am) {
            applyLockedState(am);
        }

        private void applyLockedState(AudioManager am) {
            if (am == null) return;
            try {
                
                AudioDeviceInfo inObj = null, outObj = null;
                for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
                    if (d.getId() == lockedInputDeviceId) { inObj = d; break; }
                    if (inObj == null) {
                        int t = d.getType();
                        if ("bt".equals(lockedMicRoute) && (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET)) inObj = d;
                        else if ("jack".equals(lockedMicRoute) && (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_USB_HEADSET)) inObj = d;
                        else if ("hp".equals(lockedMicRoute) && t == AudioDeviceInfo.TYPE_BUILTIN_MIC) inObj = d;
                    }
                }
                for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                    if (d.getId() == lockedOutputDeviceId) { outObj = d; break; }
                    if (outObj == null) {
                        int t = d.getType();
                        if ("bt".equals(lockedOutRoute) && (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET)) outObj = d;
                        else if ("jack".equals(lockedOutRoute) && (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET)) outObj = d;
                        else if ("speaker".equals(lockedOutRoute) && t == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) outObj = d;
                    }
                }
                nativeMic.setDevices(inObj, outObj, lockedMicRoute);

                // 1. Atur mode komunikasi & SCO hanya berdasarkan pilihan Input Mic yang terkunci
                if ("bt".equals(lockedMicRoute)) {
                    am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    am.startBluetoothSco();
                    am.setBluetoothScoOn(true);
                } else {
                    am.setBluetoothScoOn(false);
                    am.stopBluetoothSco();
                    am.setMode(("jack".equals(lockedMicRoute) || "speaker".equals(lockedOutRoute) || "jack".equals(lockedOutRoute))
                        ? AudioManager.MODE_IN_COMMUNICATION : AudioManager.MODE_NORMAL);
                }

                // 2. Kunci Output Audio secara eksklusif tanpa membuka kunci Input Mic
                am.setSpeakerphoneOn("speaker".equals(lockedOutRoute));
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    int targetOutId = lockedOutputDeviceId;
                    if (targetOutId == -1) {
                        if ("speaker".equals(lockedOutRoute)) targetOutId = findDeviceIdByType(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER);
                        else if ("jack".equals(lockedOutRoute)) targetOutId = findDeviceIdByType(AudioDeviceInfo.TYPE_WIRED_HEADSET);
                        else if ("bt".equals(lockedOutRoute)) targetOutId = findDeviceIdByType(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP);
                    }
                    for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                        if (d.getId() == targetOutId) {
                            am.setCommunicationDevice(d);
                            break;
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        private int findDeviceIdByType(int targetType) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return -1;
            for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
                if (d.getType() == targetType) return d.getId();
                if (targetType == AudioDeviceInfo.TYPE_WIRED_HEADSET && (d.getType() == AudioDeviceInfo.TYPE_USB_HEADSET || d.getType() == AudioDeviceInfo.TYPE_USB_DEVICE)) return d.getId();
                if (targetType == AudioDeviceInfo.TYPE_BLUETOOTH_SCO && d.getType() == AudioDeviceInfo.TYPE_BLE_HEADSET) return d.getId();
            }
            return -1;
        }

        @JavascriptInterface public String getLockedMicLabel() {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null || lockedInputDeviceId == -1) return "";
            for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
                if (d.getId() == lockedInputDeviceId && d.getProductName() != null) return d.getProductName().toString();
            }
            return "";
        }

        @JavascriptInterface public String getConnectedMics() {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return "[]";
            org.json.JSONArray arr = new org.json.JSONArray();
            try {
                for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
                    int t = d.getType(); String route = null, label = "";
                    if (t == AudioDeviceInfo.TYPE_BUILTIN_MIC) { route = "hp"; label = "Mic HP Internal"; }
                    else if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_USB_HEADSET || t == AudioDeviceInfo.TYPE_USB_DEVICE) {
                        route = "jack"; CharSequence pName = d.getProductName(); label = (pName != null && pName.length() > 0) ? pName.toString() : "Mic Kabel / USB";
                    } else if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                        route = "bt"; CharSequence pName = d.getProductName(); label = (pName != null && pName.length() > 0) ? pName.toString() : "Mic Bluetooth";
                    }
                    if (route != null) {
                        org.json.JSONObject obj = new org.json.JSONObject();
                        obj.put("id", d.getId()); obj.put("route", route); obj.put("name", label); arr.put(obj);
                    }
                }
            } catch (Exception ignored) {}
            return arr.toString();
        }

        @JavascriptInterface public String getConnectedOutputs() {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return "[]";
            org.json.JSONArray arr = new org.json.JSONArray();
            try {
                for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                    int t = d.getType(); String route = null, label = "";
                    if (t == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) { route = "speaker"; label = "Speaker HP Internal"; }
                    else if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET || t == AudioDeviceInfo.TYPE_USB_DEVICE) {
                        route = "jack"; CharSequence pName = d.getProductName(); label = (pName != null && pName.length() > 0) ? pName.toString() : "Output Kabel / AUX";
                    } else if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                        route = "bt"; CharSequence pName = d.getProductName(); label = (pName != null && pName.length() > 0) ? pName.toString() : "Output Bluetooth";
                    }
                    if (route != null) {
                        org.json.JSONObject obj = new org.json.JSONObject();
                        obj.put("id", d.getId()); obj.put("route", route); obj.put("name", label); arr.put(obj);
                    }
                }
            } catch (Exception ignored) {}
            return arr.toString();
        }

        @JavascriptInterface public void selectMicByDeviceId(int devId, String route) {
            lockedInputDeviceId = devId;
            lockedMicRoute = route;
            AudioManager amSync = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            applyLockedState(amSync);
            if (true) return;
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            resetAllAudioRoutes(am);
            if ("bt".equals(route)) { am.setMode(AudioManager.MODE_IN_COMMUNICATION); am.startBluetoothSco(); am.setBluetoothScoOn(true); }
            else if ("jack".equals(route)) am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            else am.setMode(AudioManager.MODE_NORMAL);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) { if (d.getId() == devId) { am.setCommunicationDevice(d); break; } }
            }
        }

        @JavascriptInterface public void selectOutputByDeviceId(int devId, String route) {
            lockedOutputDeviceId = devId;
            lockedOutRoute = route;
            AudioManager amSync = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            applyLockedState(amSync);
            if (true) return;
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            try {
                am.setSpeakerphoneOn(false);
                if (!"bt".equals(route)) { am.setBluetoothScoOn(false); am.stopBluetoothSco(); }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                    for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) { if (d.getId() == devId) { am.setCommunicationDevice(d); break; } }
                }
                if ("speaker".equals(route)) { am.setMode(AudioManager.MODE_IN_COMMUNICATION); am.setSpeakerphoneOn(true); }
                else if ("jack".equals(route)) am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                else am.setMode(AudioManager.MODE_NORMAL);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface public void forceStrictHardwareMic(String mode) {
            if ("bt".equals(mode)) setInputMicBluetooth();
            else if ("jack".equals(mode)) setInputMicJack();
            else setInputMicHP();
        }

        @JavascriptInterface public void setInputMicHP() {
            lockedInputDeviceId = findDeviceIdByType(AudioDeviceInfo.TYPE_BUILTIN_MIC);
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) { resetAllAudioRoutes(am); am.setMode(AudioManager.MODE_NORMAL); }
        }

        @JavascriptInterface public void setInputMicJack() {
            lockedInputDeviceId = findDeviceIdByType(AudioDeviceInfo.TYPE_WIRED_HEADSET);
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                resetAllAudioRoutes(am); am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                        int t = d.getType();
                        if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_USB_HEADSET) { am.setCommunicationDevice(d); break; }
                    }
                }
            }
        }

        @JavascriptInterface public void setInputMicBluetooth() {
            lockedInputDeviceId = findDeviceIdByType(AudioDeviceInfo.TYPE_BLUETOOTH_SCO);
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                resetAllAudioRoutes(am); am.setMode(AudioManager.MODE_IN_COMMUNICATION); am.startBluetoothSco(); am.setBluetoothScoOn(true);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    for (AudioDeviceInfo d : am.getAvailableCommunicationDevices()) {
                        int t = d.getType();
                        if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET) { am.setCommunicationDevice(d); break; }
                    }
                }
            }
        }

        @JavascriptInterface public void setOutputSpeakerHP() { selectOutputByDeviceId(findDeviceIdByType(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER), "speaker"); }
        @JavascriptInterface public void setOutputJackKabel() { selectOutputByDeviceId(findDeviceIdByType(AudioDeviceInfo.TYPE_WIRED_HEADSET), "jack"); }
        @JavascriptInterface public void setOutputBluetooth() { selectOutputByDeviceId(findDeviceIdByType(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP), "bt"); }

        @JavascriptInterface public void setAudioRouting(String mic, String out, boolean micOn) {
            if (micOn) {
                if ("hp".equals(mic)) setInputMicHP();
                else if ("jack".equals(mic)) setInputMicJack();
                else if ("bt".equals(mic)) setInputMicBluetooth();
            }
            if ("speaker".equals(out)) setOutputSpeakerHP();
            else if ("jack".equals(out)) setOutputJackKabel();
            else if ("bt".equals(out)) setOutputBluetooth();
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        try {
            WebView wv = getBridge().getWebView();
            wv.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public String scanHardwareDevices() {
                    AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                    boolean btIn = false, wiredIn = false, btOut = false, wiredOut = false;
                    if (am != null) {
                        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_ALL)) {
                            int t = d.getType();
                            if (d.isSource()) {
                                if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET) btIn = true;
                                if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_USB_HEADSET || t == AudioDeviceInfo.TYPE_USB_DEVICE) wiredIn = true;
                            }
                            if (d.isSink()) {
                                if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET || t == AudioDeviceInfo.TYPE_BLE_SPEAKER) btOut = true;
                                if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_HEADSET || t == AudioDeviceInfo.TYPE_AUX_LINE) wiredOut = true;
                            }
                        }
                        if (am.isBluetoothA2dpOn() || am.isBluetoothScoOn()) btOut = true;
                        if (am.isWiredHeadsetOn()) { wiredIn = true; wiredOut = true; }
                    }
                    return (btIn?"1":"0")+"|"+(wiredIn?"1":"0")+"|"+(btOut?"1":"0")+"|"+(wiredOut?"1":"0");
                }
            }, "AndroidAudioNative");
        } catch (Exception ignored) {}
    }

}