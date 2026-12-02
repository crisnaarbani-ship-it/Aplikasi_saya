package com.karaoke.pro;
import android.Manifest; import android.content.*; import android.media.*; import android.os.*; import android.view.View; import android.webkit.*;
import androidx.core.app.ActivityCompat; import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static boolean keepAudioAlive = true;
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String[] perms = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            ? new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.POST_NOTIFICATIONS}
            : new String[]{Manifest.permission.RECORD_AUDIO};
        ActivityCompat.requestPermissions(this, perms, 101);
        if (this.bridge != null && this.bridge.getWebView() != null) this.bridge.getWebView().addJavascriptInterface(new AudioBridge(), "AndroidAudio");
    }
    @Override public void onPause() { super.onPause(); if (keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) { this.bridge.getWebView().onResume(); this.bridge.getWebView().resumeTimers(); } }
    @Override public void onStop() { super.onStop(); if (keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) { this.bridge.getWebView().onResume(); this.bridge.getWebView().resumeTimers(); this.bridge.getWebView().dispatchWindowVisibilityChanged(View.VISIBLE); } }
    @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (!hasFocus && keepAudioAlive && this.bridge != null && this.bridge.getWebView() != null) this.bridge.getWebView().dispatchWindowVisibilityChanged(View.VISIBLE); }
    public class AudioBridge {
        @JavascriptInterface public void configureBackground(boolean bg, boolean notif) {
            keepAudioAlive = bg; Intent i = new Intent(MainActivity.this, KaraokeService.class); i.putExtra("showNotif", notif);
            if (bg) { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(i); else startService(i); } else stopService(i);
        }
        @JavascriptInterface public void setAudioRouting(String mic, String out, boolean micOn) {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE); if (am == null) return;
            try {
                am.setBluetoothScoOn(false); am.stopBluetoothSco(); am.setSpeakerphoneOn(false);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) am.clearCommunicationDevice();
                if (micOn && "bt".equals(mic)) { am.setMode(AudioManager.MODE_IN_COMMUNICATION); am.startBluetoothSco(); am.setBluetoothScoOn(true); }
                else am.setMode(AudioManager.MODE_NORMAL);
                if ("speaker".equals(out)) { am.setMode(AudioManager.MODE_IN_COMMUNICATION); am.setSpeakerphoneOn(true); }
            } catch (Exception e) {}
        }
    }
}
