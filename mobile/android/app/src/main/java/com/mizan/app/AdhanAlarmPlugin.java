package com.mizan.app;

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
        call.resolve(ret);
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            try {
                Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appInfo.setData(Uri.parse("package:" + getContext().getPackageName()));
                appInfo.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(appInfo);
                call.resolve();
            } catch (Exception ex2) {
                try {
                    Intent fallback = new Intent(Settings.ACTION_SETTINGS);
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(fallback);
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
}
