package com.crisna.wifivoucher;

import android.content.Intent;
import android.net.VpnService;
import android.os.ParcelFileDescriptor;

public class LocalVpnService extends VpnService {
    private ParcelFileDescriptor vpnInterface = null;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "STOP".equals(intent.getAction())) {
            stopVpn();
            return START_NOT_STICKY;
        }
        startVpn(intent != null ? intent.getStringExtra("BLOCKED_APPS") : "");
        return START_STICKY;
    }

    private void startVpn(String blockedPackagesCsv) {
        if (vpnInterface != null) return;
        try {
            Builder builder = new Builder();
            builder.setSession("WiFiFirewallHP");
            builder.addAddress("10.10.0.2", 32);
            builder.addRoute("0.0.0.0", 0);

            if (blockedPackagesCsv != null && !blockedPackagesCsv.isEmpty()) {
                for (String pkg : blockedPackagesCsv.split(",")) {
                    try {
                        builder.addAllowedApplication(pkg.trim());
                    } catch (Exception ignored) {}
                }
            }
            vpnInterface = builder.establish();
        } catch (Exception e) { e.printStackTrace(); }
    }

    private void stopVpn() {
        try {
            if (vpnInterface != null) {
                vpnInterface.close();
                vpnInterface = null;
            }
        } catch (Exception ignored) {}
        stopSelf();
    }
}
