package com.crisna.wifivoucher;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.LinkedList;
import java.util.Locale;

public class VoucherProxyService extends Service {
    public static boolean isRunning = false;
    public static final LinkedList<String> liveLogs = new LinkedList<>();
    private ServerSocket proxyServer;
    private VoucherStore store;
    private static final String CHANNEL_ID = "WiFiVoucherChannel";

    public static synchronized void addLog(String msg) {
        String time = new SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(new Date());
        liveLogs.addFirst("[" + time + "] " + msg);
        if (liveLogs.size() > 30) liveLogs.removeLast();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "STOP_SERVER".equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        store = new VoucherStore(this);
        startForegroundNotification();
        if (!isRunning) {
            isRunning = true;
            addLog("Server Voucher AKTIF di Port " + store.getProxyPort());
            new Thread(this::runServer).start();
        }
        return START_STICKY;
    }

    private void startForegroundNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Status WiFi Voucher", NotificationManager.IMPORTANCE_LOW);
            nm.createNotificationChannel(ch);
        }
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent piOpen = PendingIntent.getActivity(this, 0, openIntent, PendingIntent.FLAG_IMMUTABLE);
        Intent stopIntent = new Intent(this, VoucherProxyService.class);
        stopIntent.setAction("STOP_SERVER");
        PendingIntent piStop = PendingIntent.getService(this, 1, stopIntent, PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder builder = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        Notification notif = builder
                .setContentTitle("⚡ " + store.getPortalTitle() + " (AKTIF)")
                .setContentText("Port: " + store.getProxyPort() + " | Ketuk untuk buka kontrol")
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentIntent(piOpen)
                .addAction(android.R.drawable.ic_delete, "Matikan", piStop)
                .setOngoing(true)
                .build();
        startForeground(101, notif);
    }

    private void runServer() {
        try {
            proxyServer = new ServerSocket(store.getProxyPort());
            while (isRunning) {
                Socket client = proxyServer.accept();
                new Thread(() -> handleClient(client)).start();
            }
        } catch (Exception e) {
            if (isRunning) addLog("Error: " + e.getMessage());
        }
    }

    private void handleClient(Socket client) {
        try {
            String clientIp = client.getInetAddress().getHostAddress();
            InputStream in = client.getInputStream();
            OutputStream out = client.getOutputStream();
            BufferedReader reader = new BufferedReader(new InputStreamReader(in));
            String firstLine = reader.readLine();
            if (firstLine == null) { client.close(); return; }

            if (firstLine.startsWith("GET /")) {
                if (firstLine.contains("?code=")) {
                    String code = firstLine.split("\\?code=")[1].split(" ")[0];
                    boolean ok = store.verifyAndActivate(code, clientIp);
                    addLog(clientIp + " -> Voucher [" + code + "]: " + (ok ? "AKTIF" : "DITOLAK"));
                    sendHtmlPage(out, ok ? "AKTIF! Silakan browsing." : "KODE SALAH / KADALUARSA!", ok);
                } else {
                    addLog(clientIp + " -> Buka Halaman Login");
                    sendHtmlPage(out, "Masukkan Kode Voucher WiFi Anda", false);
                }
                client.close();
                return;
            }

            String[] parts = firstLine.split(" ");
            String method = parts[0];
            String target = parts[1];
            String host = target.replace("http://", "").split("/")[0].split(":")[0];
            int port = method.equals("CONNECT") ? 443 : 80;

            if (store.isDomainBlocked(host)) {
                addLog("🚫 BLOKIR [" + clientIp + "] -> " + host);
                String blockedMsg = "HTTP/1.1 403 Forbidden\r\nContent-Type: text/html\r\n\r\n<h2>Akses Diblokir Firewall!</h2>";
                out.write(blockedMsg.getBytes(StandardCharsets.UTF_8));
                client.close();
                return;
            }

            if (!store.isIpAuthorized(clientIp)) {
                if (method.equals("CONNECT")) out.write("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n".getBytes());
                else sendHtmlPage(out, "Waktu Habis / Belum Login Voucher", false);
                client.close();
                return;
            }

            Socket remote = new Socket(host, port);
            if (method.equals("CONNECT")) {
                out.write("HTTP/1.1 200 Connection Established\r\n\r\n".getBytes());
                out.flush();
            } else {
                remote.getOutputStream().write((firstLine + "\r\n").getBytes());
            }

            final OutputStream remoteOut = remote.getOutputStream();
            final InputStream remoteIn = remote.getInputStream();
            Thread t1 = new Thread(() -> pipeStream(in, remoteOut));
            Thread t2 = new Thread(() -> pipeStream(remoteIn, out));
            t1.start(); t2.start();
            t1.join(); t2.join();
            remote.close();
            client.close();
        } catch (Exception e) {
            try { client.close(); } catch (Exception ignored) {}
        }
    }

    private void sendHtmlPage(OutputStream out, String statusMsg, boolean success) throws IOException {
        String color = success ? "#10b981" : "#f59e0b";
        String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'>" +
                "<style>body{font-family:sans-serif;background:#0f172a;color:#fff;text-align:center;padding:30px}" +
                "input,button{padding:12px;font-size:16px;border-radius:8px;border:none;margin:8px;width:85%}" +
                "button{background:#06b6d4;color:#000;font-weight:bold}</style></head><body>" +
                "<h2>" + store.getPortalTitle() + "</h2><p style='color:" + color + "'><b>" + statusMsg + "</b></p>" +
                "<form method='GET' action='/'><input name='code' placeholder='Masukkan Kode Voucher...' required>" +
                "<button type='submit'>AKTIFKAN INTERNET</button></form></body></html>";
        byte[] bodyBytes = html.getBytes(StandardCharsets.UTF_8);
        String header = "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: " + bodyBytes.length + "\r\n\r\n";
        out.write(header.getBytes(StandardCharsets.UTF_8));
        out.write(bodyBytes);
        out.flush();
    }

    private void pipeStream(InputStream in, OutputStream out) {
        try {
            byte[] buf = new byte[4096];
            int len;
            while ((len = in.read(buf)) != -1) { out.write(buf, 0, len); out.flush(); }
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        addLog("Server Voucher DIMATIKAN");
        try { if (proxyServer != null) proxyServer.close(); } catch (Exception ignored) {}
        stopForeground(true);
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
