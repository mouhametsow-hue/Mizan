package com.mizan.app;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

/**
 * Reprogramme automatiquement toutes les alarmes Adhan après un redémarrage du téléphone,
 * une mise à jour de Mizan, un changement d'heure / de fuseau horaire ou l'activation des alarmes exactes.
 */
public class AdhanBootReceiver extends BroadcastReceiver {

    private static final String TAG = "MizanAdhanBoot";
    private static final String ACTION_QUICKBOOT = "android.intent.action.QUICKBOOT_POWERON";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        boolean isExactPermChanged = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action);
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action) ||
            ACTION_QUICKBOOT.equals(action) ||
            Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action) ||
            isExactPermChanged
        ) {
            int count = AdhanAlarmScheduler.restoreFromPrefs(context);
            Log.i(TAG, "Restored " + count + " Adhan alarms on " + action);
        }
    }
}
