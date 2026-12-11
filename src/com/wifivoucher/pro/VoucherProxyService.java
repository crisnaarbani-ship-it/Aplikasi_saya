package com.wifivoucher.pro;

import android.app.Service;
import android.content.Intent;
import android.os.IBinder;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

public class VoucherProxyService extends Service {
    public static boolean isRunning = false;
    private ServerSocket proxyServer;
    private VoucherStore store;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        store = new VoucherStore(this);
        if (!isRunning) {
            isRunning = true;
            new Thread(this::runServer).start();
        }
        return START_STICKY;
    }

    private void runServer() {
        try {
            proxyServer = new ServerSocket(8888);
            while (isRunning) {
                Socket client = proxyServer.accept();
                new Thread(() -> handleClient(client)).start();
            }
        } catch (Exception e) { e.printStackTrace(); }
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
                    sendHtmlPage(out, ok ? "AKTIF! Silakan browsing." : "KODE SALAH / KADALUARSA!", ok);
                } else {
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
                String blockedMsg = "HTTP/1.1 403 Forbidden\r\nContent-Type: text/html\r\n\r\n" +
                                    "<h2>Akses Diblokir oleh Firewall Admin!</h2>";
                out.write(blockedMsg.getBytes(StandardCharsets.UTF_8));
                client.close();
                return;
            }

            if (!store.isIpAuthorized(clientIp)) {
                if (method.equals("CONNECT")) {
                    out.write("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n".getBytes());
                } else {
                    sendHtmlPage(out, "Waktu Habis / Belum Login Voucher", false);
                }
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
                "<h2>HOTSPOT VOUCHER</h2><p style='color:" + color + "'><b>" + statusMsg + "</b></p>" +
                "<form method='GET' action='/'><input name='code' placeholder='Masukkan Kode Voucher...' required>" +
                "<button type='submit'>AKTIFKAN INTERNET</button></form></body></html>";

        String header = "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: " + html.length() + "\r\n\r\n";
        out.write((header + html).getBytes(StandardCharsets.UTF_8));
        out.flush();
    }

    private void pipeStream(InputStream in, OutputStream out) {
        try {
            byte[] buf = new byte[4096];
            int len;
            while ((len = in.read(buf)) != -1) {
                out.write(buf, 0, len);
                out.flush();
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        try { if (proxyServer != null) proxyServer.close(); } catch (Exception ignored) {}
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
