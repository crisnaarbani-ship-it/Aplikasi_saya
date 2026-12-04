package com.karaoke.pro;
import android.app.*; import android.content.*; import android.content.pm.ServiceInfo; import android.os.*;

public class KaraokeService extends Service {
    public static String currentTitle = "ProKaraoke DSP Studio";
    public static boolean isPlayingNow = false;

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            if (intent.hasExtra("trackTitle")) currentTitle = intent.getStringExtra("trackTitle");
            if (intent.hasExtra("isPlaying")) isPlayingNow = intent.getBooleanExtra("isPlaying", false);
            String mediaAct = intent.getStringExtra("mediaAction");
            if (mediaAct != null) {
                Intent b = new Intent("PROKARAOKE_MEDIA_CMD");
                b.putExtra("cmd", mediaAct);
                sendBroadcast(b);
            }
        }

        String cid = "prokaraoke_bg";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(cid, "ProKaraoke Studio", NotificationManager.IMPORTANCE_LOW);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }

        Intent openApp = new Intent(this, MainActivity.class);
        PendingIntent piOpen = PendingIntent.getActivity(this, 0, openApp, PendingIntent.FLAG_IMMUTABLE);

        PendingIntent piPrev = PendingIntent.getService(this, 1, new Intent(this, KaraokeService.class).putExtra("mediaAction", "prev"), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent piPlay = PendingIntent.getService(this, 2, new Intent(this, KaraokeService.class).putExtra("mediaAction", "toggle"), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent piNext = PendingIntent.getService(this, 3, new Intent(this, KaraokeService.class).putExtra("mediaAction", "next"), PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder nb = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(this, cid) : new Notification.Builder(this))
            .setContentTitle(currentTitle)
            .setContentText(isPlayingNow ? "Sedang Diputar • ProKaraoke DSP" : "Dijeda • ProKaraoke DSP")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(piOpen)
            .addAction(android.R.drawable.ic_media_previous, "Prev", piPrev)
            .addAction(isPlayingNow ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, isPlayingNow ? "Pause" : "Play", piPlay)
            .addAction(android.R.drawable.ic_media_next, "Next", piNext);

        Notification notif = nb.build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            int types = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK | ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            if (intent != null && intent.getBooleanExtra("withProjection", false)) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
            startForeground(1001, notif, types);
        } else {
            startForeground(1001, notif);
        }
        return START_STICKY;
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
