package com.karaoke.pro;
import android.app.*; import android.content.*; import android.content.pm.ServiceInfo; import android.os.*;

public class KaraokeService extends Service {
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String cid = "prokaraoke_bg";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(cid, "ProKaraoke Studio", NotificationManager.IMPORTANCE_LOW);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
        Notification notif = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(this, cid) : new Notification.Builder(this))
            .setContentTitle("ProKaraoke DSP Studio")
            .setContentText("Audio Studio & Perekam Aktif")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            int types = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK | ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            if (intent != null && intent.getBooleanExtra("withProjection", false)) {
                types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
            }
            startForeground(1001, notif, types);
        } else {
            startForeground(1001, notif);
        }
        return START_STICKY;
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
