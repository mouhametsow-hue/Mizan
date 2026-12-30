package com.mizan.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Programme les alarmes Adhan natives avec AlarmManager.setAlarmClock().
 * Contrairement aux notifications classiques (USAGE_NOTIFICATION), setAlarmClock() :
 *  - n'est jamais retardé par le mode Deep Doze nocturne (Fajr à 5h-6h du matin),
 *  - autorise le démarrage du Foreground Service audio sur Android 12/13/14/15,
 *  - survit aux redémarrages et mises à jour via AdhanBootReceiver.
 */
public final class AdhanAlarmScheduler {

    private static final String TAG = "MizanAdhanScheduler";
    private static final String PREFS_NAME = "mizan_adhan_alarms_v1";
    private static final String KEY_ALARMS_JSON = "alarms_json";
    private static final String KEY_ACTIVE_IDS = "active_ids";
    public static final String ACTION_PLAY_ADHAN = "com.mizan.app.ACTION_PLAY_ADHAN";
    public static final String ACTION_STOP_ADHAN = "com.mizan.app.ACTION_STOP_ADHAN";

    private AdhanAlarmScheduler() {}

    /** Stockage protégé appareil (lisible dès LOCKED_BOOT_COMPLETED avant déverrouillage du PIN). */
    private static SharedPreferences getPrefs(Context context) {
        Context storageCtx = context;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            storageCtx = context.createDeviceProtectedStorageContext();
        }
        return storageCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static boolean canScheduleExact(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return am.canScheduleExactAlarms();
        }
        return true;
    }

    public static int scheduleAll(Context context, JSONArray alarms) {
        cancelAll(context);
        if (alarms == null || alarms.length() == 0) {
            saveAlarmsToPrefs(context, new JSONArray(), new ArrayList<>());
            return 0;
        }

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;

        long now = System.currentTimeMillis();
        JSONArray keptAlarms = new JSONArray();
        List<Integer> scheduledIds = new ArrayList<>();

        for (int i = 0; i < alarms.length(); i++) {
            JSONObject obj = alarms.optJSONObject(i);
            if (obj == null) continue;
            int id = obj.optInt("id", 30000 + i);
            long triggerAt = obj.optLong("triggerAt", 0L);
            if (triggerAt <= now + 1500L) continue;

            String title = obj.optString("title", "Adhan — Mizan");
            String body = obj.optString("body", "C'est l'heure de la prière.");
            String prayerKey = obj.optString("prayerKey", "fajr");
            String prayerTime = obj.optString("prayerTime", "");
            float volume = (float) Math.max(0.1, Math.min(1.0, obj.optDouble("volume", 0.90)));

            if (scheduleSingleInternal(context, am, id, triggerAt, title, body, prayerKey, prayerTime, volume)) {
                keptAlarms.put(obj);
                scheduledIds.add(id);
            }
        }

        saveAlarmsToPrefs(context, keptAlarms, scheduledIds);
        Log.i(TAG, "Scheduled " + scheduledIds.size() + " native AlarmClock Adhan alarms");
        return scheduledIds.size();
    }

    public static boolean scheduleOneShotTest(Context context, int delaySeconds, float volume) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        cancelSingleId(context, am, 39999);
        long triggerAt = System.currentTimeMillis() + Math.max(3, Math.min(60, delaySeconds)) * 1000L;
        return scheduleSingleInternal(
            context,
            am,
            39999,
            triggerAt,
            "Test Adhan — Mizan",
            "Votre Adhan écran verrouillé fonctionne parfaitement !",
            "test",
            "",
            Math.max(0.1f, Math.min(1.0f, volume))
        );
    }

    private static PendingIntent buildAlarmOperationPendingIntent(
        Context context,
        int id,
        String title,
        String body,
        String prayerKey,
        String prayerTime,
        float volume
    ) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Sur Android 8+ (API 26+), setAlarmClock appelle directement AdhanPlaybackService
        // via getForegroundService() sans relais BroadcastReceiver intermédiaire (résiste mieux à la fenêtre fermée).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent serviceIntent = new Intent(context, AdhanPlaybackService.class);
            serviceIntent.setAction(ACTION_PLAY_ADHAN);
            serviceIntent.putExtra("id", id);
            serviceIntent.putExtra("title", title);
            serviceIntent.putExtra("body", body);
            serviceIntent.putExtra("prayerKey", prayerKey);
            serviceIntent.putExtra("prayerTime", prayerTime);
            serviceIntent.putExtra("volume", volume);
            return PendingIntent.getForegroundService(context, id, serviceIntent, flags);
        }

        Intent receiverIntent = new Intent(context, AdhanAlarmReceiver.class);
        receiverIntent.setAction(ACTION_PLAY_ADHAN);
        receiverIntent.putExtra("id", id);
        receiverIntent.putExtra("title", title);
        receiverIntent.putExtra("body", body);
        receiverIntent.putExtra("prayerKey", prayerKey);
        receiverIntent.putExtra("prayerTime", prayerTime);
        receiverIntent.putExtra("volume", volume);
        return PendingIntent.getBroadcast(context, id, receiverIntent, flags);
    }

    private static boolean scheduleSingleInternal(
        Context context,
        AlarmManager am,
        int id,
        long triggerAt,
        String title,
        String body,
        String prayerKey,
        String prayerTime,
        float volume
    ) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent operation = buildAlarmOperationPendingIntent(
            context, id, title, body, prayerKey, prayerTime, volume
        );

        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) {
                Intent showIntent = new Intent(context, MainActivity.class);
                showIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent showPi = PendingIntent.getActivity(context, id + 50000, showIntent, flags);
                AlarmManager.AlarmClockInfo clockInfo = new AlarmManager.AlarmClockInfo(triggerAt, showPi);
                am.setAlarmClock(clockInfo, operation);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, operation);
            }
            return true;
        } catch (SecurityException se) {
            Log.w(TAG, "Exact alarm denied, falling back to setAndAllowWhileIdle", se);
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, operation);
                return true;
            } catch (Exception ex) {
                Log.e(TAG, "Failed to schedule fallback Adhan alarm", ex);
                return false;
            }
        } catch (Exception ex) {
            Log.e(TAG, "Failed to schedule Adhan alarm", ex);
            return false;
        }
    }

    private static void cancelSingleId(Context context, AlarmManager am, int id) {
        int flags = PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent svcIntent = new Intent(context, AdhanPlaybackService.class);
            svcIntent.setAction(ACTION_PLAY_ADHAN);
            PendingIntent svcPi = PendingIntent.getForegroundService(context, id, svcIntent, flags);
            if (svcPi != null) {
                if (am != null) am.cancel(svcPi);
                svcPi.cancel();
            }
        }
        // Annule aussi d'éventuelles anciennes alarmes BroadcastReceiver issues de la v53
        Intent bcIntent = new Intent(context, AdhanAlarmReceiver.class);
        bcIntent.setAction(ACTION_PLAY_ADHAN);
        PendingIntent bcPi = PendingIntent.getBroadcast(context, id, bcIntent, flags);
        if (bcPi != null) {
            if (am != null) am.cancel(bcPi);
            bcPi.cancel();
        }
    }

    public static void cancelAll(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences prefs = getPrefs(context);
        String rawIds = prefs.getString(KEY_ACTIVE_IDS, "[]");
        try {
            JSONArray ids = new JSONArray(rawIds);
            for (int i = 0; i < ids.length(); i++) {
                int id = ids.optInt(i, -1);
                if (id < 0) continue;
                cancelSingleId(context, am, id);
            }
        } catch (Exception ex) {
            Log.w(TAG, "Error cancelling old Adhan alarms", ex);
        }
        prefs.edit().remove(KEY_ACTIVE_IDS).apply();
    }

    /** Annule toutes les alarmes ET efface la sauvegarde afin qu'un redémarrage ne les réactive pas. */
    public static void clearAll(Context context) {
        cancelAll(context);
        saveAlarmsToPrefs(context, new JSONArray(), new ArrayList<>());
    }

    public static int restoreFromPrefs(Context context) {
        SharedPreferences prefs = getPrefs(context);
        String raw = prefs.getString(KEY_ALARMS_JSON, "[]");
        try {
            JSONArray saved = new JSONArray(raw);
            return scheduleAll(context, saved);
        } catch (Exception ex) {
            Log.w(TAG, "Failed restoring Adhan alarms from prefs", ex);
            return 0;
        }
    }

    public static JSONObject getStatusSummary(Context context) {
        SharedPreferences prefs = getPrefs(context);
        String raw = prefs.getString(KEY_ALARMS_JSON, "[]");
        long now = System.currentTimeMillis();
        int upcomingCount = 0;
        long nextAt = 0L;
        String nextLabel = "";
        try {
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                long ts = o.optLong("triggerAt", 0L);
                if (ts > now) {
                    upcomingCount++;
                    if (nextAt == 0L || ts < nextAt) {
                        nextAt = ts;
                        nextLabel = o.optString("title", "");
                    }
                }
            }
        } catch (Exception ignored) {}

        JSONObject summary = new JSONObject();
        try {
            summary.put("scheduledCount", upcomingCount);
            summary.put("nextAlarmAt", nextAt);
            summary.put("nextAlarmLabel", nextLabel);
        } catch (Exception ignored) {}
        return summary;
    }

    private static void saveAlarmsToPrefs(Context context, JSONArray alarms, List<Integer> ids) {
        JSONArray idArr = new JSONArray();
        for (Integer id : ids) idArr.put(id);
        getPrefs(context)
            .edit()
            .putString(KEY_ALARMS_JSON, alarms.toString())
            .putString(KEY_ACTIVE_IDS, idArr.toString())
            .apply();
    }
}
