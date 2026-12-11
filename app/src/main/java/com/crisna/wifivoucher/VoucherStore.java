package com.crisna.wifivoucher;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Iterator;

public class VoucherStore {
    private static final String PREF_NAME = "WiFiVoucherDB";
    private SharedPreferences prefs;

    public VoucherStore(Context context) {
        prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public void addVoucher(String code, int minutes, String profile) {
        try {
            JSONObject vouchers = new JSONObject(prefs.getString("vouchers", "{}"));
            JSONObject item = new JSONObject();
            item.put("minutes", minutes);
            item.put("profile", profile);
            item.put("startTime", 0L);
            item.put("clientIp", "");
            vouchers.put(code.toUpperCase(), item);
            prefs.edit().putString("vouchers", vouchers.toString()).apply();
        } catch (Exception e) { e.printStackTrace(); }
    }

    public synchronized boolean verifyAndActivate(String code, String clientIp) {
        try {
            code = code.trim().toUpperCase();
            JSONObject vouchers = new JSONObject(prefs.getString("vouchers", "{}"));
            if (!vouchers.has(code)) return false;

            JSONObject item = vouchers.getJSONObject(code);
            long startTime = item.getLong("startTime");
            long durationMs = item.getInt("minutes") * 60_000L;
            String boundIp = item.getString("clientIp");

            if (startTime == 0L) {
                item.put("startTime", System.currentTimeMillis());
                item.put("clientIp", clientIp);
                vouchers.put(code, item);
                prefs.edit().putString("vouchers", vouchers.toString()).apply();
                return true;
            }

            if (boundIp.equals(clientIp) && (System.currentTimeMillis() - startTime) < durationMs) {
                return true;
            }
        } catch (Exception e) { e.printStackTrace(); }
        return false;
    }

    public boolean isIpAuthorized(String clientIp) {
        if (clientIp.equals("127.0.0.1")) return true;
        try {
            JSONObject vouchers = new JSONObject(prefs.getString("vouchers", "{}"));
            Iterator<String> keys = vouchers.keys();
            while (keys.hasNext()) {
                JSONObject item = vouchers.getJSONObject(keys.next());
                if (clientIp.equals(item.getString("clientIp"))) {
                    long startTime = item.getLong("startTime");
                    long durationMs = item.getInt("minutes") * 60_000L;
                    if (startTime > 0 && (System.currentTimeMillis() - startTime) < durationMs) {
                        return true;
                    }
                }
            }
        } catch (Exception e) { e.printStackTrace(); }
        return false;
    }

    public void deleteVoucher(String code) {
        try {
            JSONObject vouchers = new JSONObject(prefs.getString("vouchers", "{}"));
            vouchers.remove(code);
            prefs.edit().putString("vouchers", vouchers.toString()).apply();
        } catch (Exception e) { e.printStackTrace(); }
    }

    public void addBlockedDomain(String domain) {
        try {
            JSONArray list = new JSONArray(prefs.getString("blocked_domains", "[\"judionline.com\",\"porn.com\"]"));
            list.put(domain.toLowerCase().trim());
            prefs.edit().putString("blocked_domains", list.toString()).apply();
        } catch (Exception e) { e.printStackTrace(); }
    }

    public void removeBlockedDomain(String domain) {
        try {
            JSONArray oldList = new JSONArray(prefs.getString("blocked_domains", "[]"));
            JSONArray newList = new JSONArray();
            for (int i = 0; i < oldList.length(); i++) {
                if (!oldList.getString(i).equalsIgnoreCase(domain)) {
                    newList.put(oldList.getString(i));
                }
            }
            prefs.edit().putString("blocked_domains", newList.toString()).apply();
        } catch (Exception e) { e.printStackTrace(); }
    }

    public boolean isDomainBlocked(String host) {
        if (host == null) return false;
        host = host.toLowerCase();
        try {
            JSONArray list = new JSONArray(prefs.getString("blocked_domains", "[\"judionline.com\",\"porn.com\"]"));
            for (int i = 0; i < list.length(); i++) {
                if (host.contains(list.getString(i))) return true;
            }
        } catch (Exception e) { e.printStackTrace(); }
        return false;
    }

    public void saveSettings(String portalTitle, int proxyPort, String adminPass, String allowedApps, boolean autoStart) {
        prefs.edit()
            .putString("portal_title", portalTitle)
            .putInt("proxy_port", proxyPort)
            .putString("admin_pass", adminPass)
            .putString("allowed_apps", allowedApps)
            .putBoolean("auto_start", autoStart)
            .apply();
    }

    public String getPortalTitle() { return prefs.getString("portal_title", "HOTSPOT VOUCHER"); }
    public int getProxyPort() { return prefs.getInt("proxy_port", 8888); }
    public String getAdminPass() { return prefs.getString("admin_pass", ""); }
    public String getAllowedApps() { return prefs.getString("allowed_apps", "com.whatsapp,com.android.chrome"); }
    public boolean isAutoStart() { return prefs.getBoolean("auto_start", false); }

    public void resetAll() { prefs.edit().clear().apply(); }

    public String getDashboardDataJson() {
        try {
            JSONObject res = new JSONObject();
            res.put("vouchers", new JSONObject(prefs.getString("vouchers", "{}")));
            res.put("blocked", new JSONArray(prefs.getString("blocked_domains", "[\"judionline.com\",\"porn.com\"]")));
            JSONObject cfg = new JSONObject();
            cfg.put("portalTitle", getPortalTitle());
            cfg.put("proxyPort", getProxyPort());
            cfg.put("adminPass", getAdminPass());
            cfg.put("allowedApps", getAllowedApps());
            cfg.put("autoStart", isAutoStart());
            res.put("settings", cfg);
            return res.toString();
        } catch (Exception e) { return "{}"; }
    }
}
