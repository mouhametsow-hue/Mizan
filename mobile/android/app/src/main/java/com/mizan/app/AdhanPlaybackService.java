package com.mizan.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * Service Android natif au premier plan (mediaPlayback) qui lit l'intégralité de Adhan_Net.mp3
 * sur le canal Alarme (USAGE_ALARM) même écran verrouillé, en veille profonde ou en mode vibreur/nuit,
 * avec bouton « Arrêter l'Adhan » directement sur l'écran de verrouillage.
 */
public class AdhanPlaybackService extends Service {

    private static final String TAG = "MizanAdhanService";
    private static final String CHANNEL_SILENT_PLAYBACK = "mizan_adhan_alarm_v2";
    private static final String CHANNEL_FALLBACK_SOUND = "mizan_adhan_fallback_v2";
    private static final int FOREGROUND_NOTIF_ID = 41001;

    private MediaPlayer mediaPlayer;
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;

    public static void stop(Context context) {
        try {
            Intent stopIntent = new Intent(context, AdhanPlaybackService.class);
            context.stopService(stopIntent);
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        ensurePlaybackChannel(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (AdhanAlarmScheduler.ACTION_STOP_ADHAN.equals(intent.getAction())) {
            stopPlaybackAndFinish();
            return START_NOT_STICKY;
        }

        // Maintient immédiatement le CPU éveillé dès le réveil direct par AlarmManager
        acquireWakeLock();

        String title = intent.getStringExtra("title") != null
            ? intent.getStringExtra("title")
            : "Adhan — Mizan";
        String body = intent.getStringExtra("body") != null
            ? intent.getStringExtra("body")
            : "C'est l'heure de la prière.";
        float volume = intent.getFloatExtra("volume", 0.90f);

        Notification notification = buildOngoingNotification(this, title, body);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(FOREGROUND_NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(FOREGROUND_NOTIF_ID, notification);
            }
        } catch (Exception ex) {
            Log.e(TAG, "startForeground failed, using fallback notification", ex);
            AdhanAlarmReceiver.releaseHandoffWakeLock();
            releaseWakeLock();
            postFallbackNotification(this, title, body);
            stopSelf();
            return START_NOT_STICKY;
        }

        AdhanAlarmReceiver.releaseHandoffWakeLock();
        startAdhanAudio(Math.max(0.15f, Math.min(1.0f, volume)));
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Ne coupe jamais un Adhan en cours si l'utilisateur ferme la fenêtre de Mizan
        super.onTaskRemoved(rootIntent);
    }

    private void acquireWakeLock() {
        releaseWakeLock();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            try {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mizan:adhan_playback");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(5 * 60 * 1000L); // Sécurité : 5 min max
            } catch (Exception ignored) {}
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (Exception ignored) {}
        }
        wakeLock = null;
    }

    private void requestAlarmAudioFocus(AudioAttributes attrs) {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setOnAudioFocusChangeListener(change -> {
                        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                            stopPlaybackAndFinish();
                        }
                    })
                    .build();
                audioManager.requestAudioFocus(focusRequest);
            }
        } catch (Exception ignored) {}
    }

    private void abandonAlarmAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            }
        } catch (Exception ignored) {}
        focusRequest = null;
    }

    private void startAdhanAudio(float volume) {
        releaseMediaPlayer();
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build();

        requestAlarmAudioFocus(attrs);

        try (AssetFileDescriptor afd = getResources().openRawResourceFd(R.raw.adhan_net)) {
            if (afd == null) {
                Log.e(TAG, "R.raw.adhan_net missing");
                stopPlaybackAndFinish();
                return;
            }
            MediaPlayer mp = new MediaPlayer();
            mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mp.setAudioAttributes(attrs);
            mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            mp.setVolume(volume, volume);
            mp.setLooping(false);
            mp.setOnCompletionListener(player -> stopPlaybackAndFinish());
            mp.setOnErrorListener((player, what, extra) -> {
                Log.e(TAG, "MediaPlayer error: what=" + what + ", extra=" + extra);
                stopPlaybackAndFinish();
                return true;
            });
            mp.prepare();
            mp.start();
            mediaPlayer = mp;
        } catch (Exception ex) {
            Log.e(TAG, "Failed to play R.raw.adhan_net", ex);
            stopPlaybackAndFinish();
        }
    }

    private void releaseMediaPlayer() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {}
            try { mediaPlayer.reset(); } catch (Exception ignored) {}
            try { mediaPlayer.release(); } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void stopPlaybackAndFinish() {
        releaseMediaPlayer();
        abandonAlarmAudioFocus();
        releaseWakeLock();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {}
        stopSelf();
    }

    @Override
    public void onDestroy() {
        releaseMediaPlayer();
        abandonAlarmAudioFocus();
        releaseWakeLock();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static void ensurePlaybackChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_SILENT_PLAYBACK) == null) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_SILENT_PLAYBACK,
                "Réveil Adhan (écran éteint)",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Lecture complète de l'Adhan à l'heure exacte de chaque prière");
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.enableVibration(true);
            ch.enableLights(true);
            ch.setLightColor(Color.parseColor("#0D7362"));
            ch.setSound(null, null); // Le son est joué en entier par MediaPlayer (USAGE_ALARM)
            nm.createNotificationChannel(ch);
        }
    }

    private static Notification buildOngoingNotification(Context context, String title, String body) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openIntent.putExtra("stop_adhan", true);
        PendingIntent openPi = PendingIntent.getActivity(context, 41002, openIntent, flags);

        Intent stopIntent = new Intent(context, AdhanAlarmReceiver.class);
        stopIntent.setAction(AdhanAlarmScheduler.ACTION_STOP_ADHAN);
        PendingIntent stopPi = PendingIntent.getBroadcast(context, 41003, stopIntent, flags);

        return new NotificationCompat.Builder(context, CHANNEL_SILENT_PLAYBACK)
            .setSmallIcon(R.drawable.ic_stat_mizan)
            .setColor(Color.parseColor("#0D7362"))
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openPi)
            .setDeleteIntent(stopPi)
            .addAction(0, "Arrêter l'Adhan", stopPi)
            .build();
    }

    /** Repli notification sonore USAGE_ALARM si un constructeur bloquait exceptionnellement le service. */
    public static void postFallbackNotification(Context context, String title, String body) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Uri soundUri = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + context.getPackageName() + "/raw/adhan_net");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_FALLBACK_SOUND) == null) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_FALLBACK_SOUND,
                "Alertes Adhan de secours",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.enableVibration(true);
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            ch.setSound(soundUri, attrs);
            nm.createNotificationChannel(ch);
        }

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPi = PendingIntent.getActivity(context, 41004, openIntent, flags);

        Notification notif = new NotificationCompat.Builder(context, CHANNEL_FALLBACK_SOUND)
            .setSmallIcon(R.drawable.ic_stat_mizan)
            .setColor(Color.parseColor("#0D7362"))
            .setContentTitle(title != null ? title : "Adhan — Mizan")
            .setContentText(body != null ? body : "C'est l'heure de la prière.")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(soundUri, AudioManager.STREAM_ALARM)
            .setAutoCancel(true)
            .setContentIntent(openPi)
            .build();
        nm.notify(FOREGROUND_NOTIF_ID + 1, notif);
    }
}
