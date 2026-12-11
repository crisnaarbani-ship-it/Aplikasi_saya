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
            addLog("Captive Portal & Voucher AKTIF di Port " + store.getProxyPort());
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
                .setContentTitle("⚡ " + store.getPortalTitle() + " (PORTAL AKTIF)")
                .setContentText("Auto-Login Voucher Berjalan di Port " + store.getProxyPort())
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
            String localServerIp = client.getLocalAddress().getHostAddress();
            int localPort = store.getProxyPort();

            InputStream in = client.getInputStream();
            OutputStream out = client.getOutputStream();
            BufferedReader reader = new BufferedReader(new InputStreamReader(in));
            String firstLine = reader.readLine();
            if (firstLine == null) { client.close(); return; }

            boolean isCaptiveCheck = firstLine.contains("generate_204") ||
                                     firstLine.contains("gen_204") ||
                                     firstLine.contains("hotspot-detect") ||
                                     firstLine.contains("connecttest.txt");

            if (firstLine.startsWith("GET /") || firstLine.contains("http://" + localServerIp)) {
                if (firstLine.contains("?code=")) {
                    String code = firstLine.split("\\?code=")[1].split(" ")[0].split("&")[0];
                    boolean ok = store.verifyAndActivate(code, clientIp);
                    if (ok) {
                        Intent unlock = new Intent(this, LocalVpnService.class);
                        unlock.setAction("UNLOCK_INTERNET");
                        startService(unlock);
                    }
                    addLog(clientIp + " -> Input Voucher [" + code + "]: " + (ok ? "SUKSES" : "GAGAL"));
                    sendHtmlPage(out, ok ? "VOUCHER AKTIF! Internet sudah terbuka." : "KODE SALAH / KADALUARSA!", ok);
                } else {
                    addLog(clientIp + " -> Masuk Halaman Voucher");
                    sendHtmlPage(out, "Silakan Masukkan Kode Voucher untuk Internetan", false);
                }
                client.close();
                return;
            }

            if (!store.isIpAuthorized(clientIp)) {
                addLog("📲 Auto-Redirect [" + clientIp + "] -> Halaman Voucher");
                if (isCaptiveCheck || firstLine.startsWith("GET http://")) {
                    String portalUrl = "http://" + localServerIp + ":" + localPort + "/";
                    String redirect = "HTTP/1.1 302 Found\r\n" +
                                      "Location: " + portalUrl + "\r\n" +
                                      "Cache-Control: no-cache, no-store, must-revalidate\r\n" +
                                      "Content-Length: 0\r\n\r\n";
                    out.write(redirect.getBytes(StandardCharsets.UTF_8));
                    out.flush();
                } else {
                    sendHtmlPage(out, "Akses Terkunci! Masukkan Kode Voucher", false);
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
                String blockedMsg = "HTTP/1.1 403 Forbidden\r\nContent-Type: text/html\r\n\r\n<h2>Website Diblokir Admin!</h2>";
                out.write(blockedMsg.getBytes(StandardCharsets.UTF_8));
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
        String color = success ? "#10b981" : "#38bdf8";
        String html = "<!DOCTYPE html><html><head><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1'>" +
                "<title>Login Voucher WiFi</title>" +
                "<style>body{font-family:system-ui,sans-serif;background:#0b1120;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px}" +
                ".box{background:#1e293b;padding:24px;border-radius:16px;width:100%;max-width:360px;text-align:center}" +
                "h2{color:#06b6d4;margin-top:0}input{width:100%;padding:14px;font-size:18px;text-align:center;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#fff;box-sizing:border-box;margin:12px 0}" +
                "button{width:100%;padding:14px;font-size:16px;border-radius:10px;border:none;background:#06b6d4;color:#000;font-weight:bold}</style></head><body>" +
                "<div class='box'><h2>⚡ " + store.getPortalTitle() + "</h2>" +
                "<p style='color:" + color + ";font-size:14px'><b>" + statusMsg + "</b></p>" +
                "<form method='GET' action='/'><input name='code' placeholder='KODE VOUCHER' required>" +
                "<button type='submit'>MASUKKAN VOUCHER</button></form></div></body></html>";

        byte[] bodyBytes = html.getBytes(StandardCharsets.UTF_8);
        String header = "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-cache\r\nContent-Length: " + bodyBytes.length + "\r\n\r\n";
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
