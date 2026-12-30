package com.mizan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.content.ContextCompat;

/**
 * Récepteur natif déclenché à la seconde exacte de la prière (même écran éteint / Deep Doze)
 * ou lorsque l'utilisateur appuie sur « Arrêter l'Adhan » sur l'écran verrouillé.
 */
public class AdhanAlarmReceiver extends BroadcastReceiver {

    private static final String TAG = "MizanAdhanReceiver";
    private static final Object LOCK_GUARD = new Object();
    private static PowerManager.WakeLock handoffLock;

    public static void releaseHandoffWakeLock() {
        synchronized (LOCK_GUARD) {
            if (handoffLock != null && handoffLock.isHeld()) {
                try { handoffLock.release(); } catch (Exception ignored) {}
            }
            handoffLock = null;
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();

        if (AdhanAlarmScheduler.ACTION_STOP_ADHAN.equals(action)) {
            AdhanPlaybackService.stop(context);
            return;
        }

        // Maintient le CPU éveillé jusqu'à ce qu'AdhanPlaybackService prenne le relais (relâché dans le service ou après 15 s max)
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            synchronized (LOCK_GUARD) {
                try {
                    if (handoffLock != null && handoffLock.isHeld()) {
                        handoffLock.release();
                    }
                    handoffLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mizan:adhan_handoff");
                    handoffLock.setReferenceCounted(false);
                    handoffLock.acquire(15_000L);
                } catch (Exception ignored) {}
            }
        }

        Intent serviceIntent = new Intent(context, AdhanPlaybackService.class);
        serviceIntent.setAction(AdhanAlarmScheduler.ACTION_PLAY_ADHAN);
        serviceIntent.putExtra("title", intent.getStringExtra("title"));
        serviceIntent.putExtra("body", intent.getStringExtra("body"));
        serviceIntent.putExtra("prayerKey", intent.getStringExtra("prayerKey"));
        serviceIntent.putExtra("prayerTime", intent.getStringExtra("prayerTime"));
        serviceIntent.putExtra("volume", intent.getFloatExtra("volume", 0.90f));

        try {
            ContextCompat.startForegroundService(context, serviceIntent);
        } catch (Exception ex) {
            Log.e(TAG, "Unable to start AdhanPlaybackService from background", ex);
            releaseHandoffWakeLock();
            AdhanPlaybackService.postFallbackNotification(
                context,
                intent.getStringExtra("title"),
                intent.getStringExtra("body")
            );
        }
    }
}
