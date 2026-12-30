package com.mizan.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

@CapacitorPlugin(name = "AdhanAlarm")
public class AdhanAlarmPlugin extends Plugin {

    @PluginMethod
    public void scheduleAdhans(PluginCall call) {
        JSArray alarms = call.getArray("alarms");
        int count = AdhanAlarmScheduler.scheduleAll(getContext(), alarms);
        JSObject ret = new JSObject();
        ret.put("scheduledCount", count);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAllAdhans(PluginCall call) {
        AdhanAlarmScheduler.clearAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void stopAdhan(PluginCall call) {
        AdhanPlaybackService.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void testAdhanInSeconds(PluginCall call) {
        int seconds = call.getInt("seconds", 10);
        float volume = call.getFloat("volume", 0.90f);
        boolean ok = AdhanAlarmScheduler.scheduleOneShotTest(getContext(), seconds, volume);
        JSObject ret = new JSObject();
        ret.put("scheduled", ok);
        ret.put("seconds", seconds);
        call.resolve(ret);
    }

    @PluginMethod
    public void checkStatus(PluginCall call) {
        Context ctx = getContext();
        boolean exact = AdhanAlarmScheduler.canScheduleExact(ctx);
        boolean notifEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        boolean batteryIgnored = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                batteryIgnored = pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
            }
        }
        JSONObject summary = AdhanAlarmScheduler.getStatusSummary(ctx);

        JSObject ret = new JSObject();
        ret.put("canScheduleExactAlarms", exact);
        ret.put("notificationsEnabled", notifEnabled);
        ret.put("ignoringBatteryOptimizations", batteryIgnored);
        ret.put("scheduledCount", summary.optInt("scheduledCount", 0));
        ret.put("nextAlarmAt", summary.optLong("nextAlarmAt", 0L));
        ret.put("nextAlarmLabel", summary.optString("nextAlarmLabel", ""));
        ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();

        // Popup système Android direct en 1 clic (« Autoriser Mizan en arrière-plan ? »)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            boolean alreadyIgnored = pm != null && pm.isIgnoringBatteryOptimizations(pkg);
            if (!alreadyIgnored) {
                try {
                    Intent directReq = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    directReq.setData(Uri.parse("package:" + pkg));
                    directReq.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(directReq);
                    call.resolve();
                    return;
                } catch (Exception ignored) {}
            }
        }

        try {
            Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            try {
                Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appInfo.setData(Uri.parse("package:" + pkg));
                appInfo.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(appInfo);
                call.resolve();
            } catch (Exception ex2) {
                try {
                    Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(fallback);
                    call.resolve();
                } catch (Exception ex3) {
                    call.reject("Impossible d'ouvrir les réglages batterie.");
                }
            }
        }
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve();
                return;
            } catch (Exception ignored) {}
        }
        openBatterySettings(call);
    }

    /**
     * Ouvre directement le menu « Démarrage automatique / Lancement en arrière-plan »
     * adapté à la marque du téléphone (Xiaomi, Tecno, Infinix, Oppo, Realme, Vivo, Huawei, Samsung, OnePlus...)
     * avec repli propre sur la fiche système de Mizan.
     */
    @PluginMethod
    public void openAutoStartSettings(PluginCall call) {
        Context ctx = getContext();
        String brand = ((Build.MANUFACTURER != null ? Build.MANUFACTURER : "") + " " + (Build.BRAND != null ? Build.BRAND : ""))
            .toLowerCase(Locale.ROOT);

        List<ComponentName> targets = new ArrayList<>();
        if (brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco")) {
            targets.add(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
            targets.add(new ComponentName("com.miui.securitycenter", "com.miui.powercenter.PowerSettings"));
        } else if (brand.contains("tecno") || brand.contains("infinix") || brand.contains("itel") || brand.contains("transsion")) {
            targets.add(new ComponentName("com.transsion.phonemaster", "com.cyin.himgr.autostart.AutoStartActivity"));
            targets.add(new ComponentName("com.transsion.phonemaster", "com.transsion.phonemaster.autostart.AutoStartActivity"));
            targets.add(new ComponentName("com.transsion.phonemaster", "com.cyin.himgr.MainActivity"));
        } else if (brand.contains("oppo") || brand.contains("realme")) {
            targets.add(new ComponentName("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"));
            targets.add(new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"));
            targets.add(new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"));
            targets.add(new ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"));
        } else if (brand.contains("oneplus")) {
            targets.add(new ComponentName("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"));
            targets.add(new ComponentName("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"));
        } else if (brand.contains("vivo") || brand.contains("iqoo")) {
            targets.add(new ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"));
            targets.add(new ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"));
            targets.add(new ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"));
        } else if (brand.contains("huawei") || brand.contains("honor")) {
            targets.add(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"));
            targets.add(new ComponentName("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"));
            targets.add(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity"));
            targets.add(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"));
        } else if (brand.contains("samsung")) {
            targets.add(new ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"));
            targets.add(new ComponentName("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity"));
        } else if (brand.contains("asus")) {
            targets.add(new ComponentName("com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity"));
        }

        for (ComponentName cn : targets) {
            try {
                Intent intent = new Intent();
                intent.setComponent(cn);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
                JSObject ret = new JSObject();
                ret.put("opened", "oem");
                ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
                call.resolve(ret);
                return;
            } catch (Exception ignored) {}
        }

        // Sur Tecno / Infinix / Itel, tente aussi l'ouverture directe de Phone Master si installé
        if (brand.contains("tecno") || brand.contains("infinix") || brand.contains("itel") || brand.contains("transsion")) {
            try {
                Intent pmIntent = ctx.getPackageManager().getLaunchIntentForPackage("com.transsion.phonemaster");
                if (pmIntent != null) {
                    pmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(pmIntent);
                    JSObject ret = new JSObject();
                    ret.put("opened", "phonemaster");
                    ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
                    call.resolve(ret);
                    return;
                }
            } catch (Exception ignored) {}
        }

        // Repli universel garanti : fiche système de Mizan (Batterie / Démarrage auto / Permissions)
        try {
            Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            appInfo.setData(Uri.parse("package:" + ctx.getPackageName()));
            appInfo.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(appInfo);
            JSObject ret = new JSObject();
            ret.put("opened", "app_info");
            ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Impossible d'ouvrir les réglages de démarrage automatique.");
        }
    }
}
