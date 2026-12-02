package com.karaoke.pro;
import android.app.*; import android.content.*; import android.os.*;

public class KaraokeService extends Service {
    private PowerManager.WakeLock wakeLock;
    private static final String CHANNEL_ID = "ProKaraokeBgChannel";
    @Override public void onCreate() { super.onCreate(); PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE); if (pm != null) { wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ProKaraoke::WakeLock"); wakeLock.acquire(); } }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        boolean showNotif = intent == null || intent.getBooleanExtra("showNotif", true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "ProKaraoke BG", showNotif ? NotificationManager.IMPORTANCE_LOW : NotificationManager.IMPORTANCE_MIN);
            NotificationManager nm = getSystemService(NotificationManager.class); if (nm != null) nm.createNotificationChannel(ch);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        b.setContentTitle(showNotif ? "ProKaraoke Studio" : "").setContentText(showNotif ? "Audio & Mic aktif" : "").setSmallIcon(android.R.drawable.ic_btn_speak_now).setOngoing(true);
        startForeground(101, b.build()); return START_STICKY;
    }
    @Override public void onDestroy() { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); stopForeground(true); super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }
}
