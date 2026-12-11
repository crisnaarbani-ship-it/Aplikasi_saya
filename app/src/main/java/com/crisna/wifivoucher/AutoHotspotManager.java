package com.crisna.wifivoucher;

import android.content.Context;
import android.net.wifi.p2p.WifiP2pManager;
import android.os.Looper;

public class AutoHotspotManager {
    private WifiP2pManager manager;
    private WifiP2pManager.Channel channel;
    public static String activeSsid = "Menunggu...";
    public static String activePass = "Menunggu...";

    public AutoHotspotManager(Context context) {
        manager = (WifiP2pManager) context.getSystemService(Context.WIFI_P2P_SERVICE);
        if (manager != null) {
            channel = manager.initialize(context, Looper.getMainLooper(), null);
        }
    }

    public void startAutoHotspot() {
        if (manager == null || channel == null) return;
        try {
            manager.removeGroup(channel, new WifiP2pManager.ActionListener() {
                @Override public void onSuccess() { createGroup(); }
                @Override public void onFailure(int reason) { createGroup(); }
            });
        } catch (SecurityException e) {
            VoucherProxyService.addLog("⚠️ Izin Lokasi/WiFi diperlukan untuk Auto-Hotspot");
        }
    }

    private void createGroup() {
        try {
            manager.createGroup(channel, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    manager.requestGroupInfo(channel, group -> {
                        if (group != null) {
                            activeSsid = group.getNetworkName();
                            activePass = group.getPassphrase();
                            VoucherProxyService.addLog("📡 HOTSPOT NYALA | SSID: " + activeSsid + " | Pass: " + activePass);
                        }
                    });
                }
                @Override
                public void onFailure(int reason) {
                    VoucherProxyService.addLog("⚠️ Auto-Hotspot kode " + reason + " (Gunakan Hotspot HP)");
                }
            });
        } catch (SecurityException ignored) {}
    }

    public void stopAutoHotspot() {
        if (manager != null && channel != null) {
            try { manager.removeGroup(channel, null); } catch (SecurityException ignored) {}
        }
    }
}
