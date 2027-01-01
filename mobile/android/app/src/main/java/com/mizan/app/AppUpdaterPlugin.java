package com.mizan.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Mise à jour Android intégrée dans Mizan :
 * - Télécharge Mizan.apk directement en arrière-plan depuis GitHub Releases (liste blanche HTTPS stricte)
 * - Vérifie la signature de format APK et l'identifiant de paquet (com.mizan.app)
 * - Ouvre immédiatement l'écran système Android « Voulez-vous mettre à jour cette application ? »
 * - Gère en 1 clic la permission « Sources inconnues » (Android 8+) puis reprend l'installation au retour.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String TAG = "MizanAppUpdater";
    private static final long MAX_APK_BYTES = 60L * 1024L * 1024L; // 60 Mo max
    private static final long MIN_APK_BYTES = 1024L * 1024L;       // 1 Mo min
    private static final int MAX_REDIRECTS = 5;
    private static final String UPDATES_DIR = "updates";
    private static final String UPDATE_APK_NAME = "Mizan-update.apk";

    private static final AtomicBoolean IS_DOWNLOADING = new AtomicBoolean(false);

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (!isAllowedInitialUrl(rawUrl)) {
            call.reject("URL de mise à jour non autorisée.");
            return;
        }

        if (!IS_DOWNLOADING.compareAndSet(false, true)) {
            call.reject("Un téléchargement est déjà en cours.");
            return;
        }

        Context appCtx = getContext().getApplicationContext();

        new Thread(() -> {
            File partFile = null;
            try {
                File updatesDir = new File(appCtx.getCacheDir(), UPDATES_DIR);
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("Impossible de préparer le dossier de mise à jour.");
                }

                File finalApk = new File(updatesDir, UPDATE_APK_NAME);
                partFile = new File(updatesDir, UPDATE_APK_NAME + ".part");
                if (partFile.exists()) partFile.delete();

                emitProgress(0, 0L, 0L, "downloading");
                downloadVerifiedApk(rawUrl, partFile);

                if (!isValidMizanApk(appCtx, partFile)) {
                    throw new IOException("Le fichier téléchargé est invalide ou incomplet.");
                }

                if (finalApk.exists()) finalApk.delete();
                if (!partFile.renameTo(finalApk)) {
                    throw new IOException("Impossible de finaliser le fichier APK.");
                }

                JSObject result = launchInstallOrAskPermission(appCtx, finalApk);
                call.resolve(result);
            } catch (Exception ex) {
                Log.e(TAG, "Erreur mise à jour intégrée", ex);
                if (partFile != null && partFile.exists()) {
                    partFile.delete();
                }
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Échec du téléchargement de la mise à jour.");
            } finally {
                IS_DOWNLOADING.set(false);
            }
        }, "MizanApkUpdater").start();
    }

    @PluginMethod
    public void resumePendingInstall(PluginCall call) {
        Context appCtx = getContext().getApplicationContext();
        File apkFile = new File(new File(appCtx.getCacheDir(), UPDATES_DIR), UPDATE_APK_NAME);
        if (!apkFile.exists() || !isValidMizanApk(appCtx, apkFile)) {
            JSObject ret = new JSObject();
            ret.put("status", "none");
            call.resolve(ret);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !appCtx.getPackageManager().canRequestPackageInstalls()) {
            JSObject ret = new JSObject();
            ret.put("status", "permission_required");
            call.resolve(ret);
            return;
        }
        try {
            startInstallerActivity(appCtx, apkFile);
            JSObject ret = new JSObject();
            ret.put("status", "installing");
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Impossible d'ouvrir l'installateur Android.");
        }
    }

    @PluginMethod
    public void cleanupCache(PluginCall call) {
        try {
            File updatesDir = new File(getContext().getApplicationContext().getCacheDir(), UPDATES_DIR);
            if (updatesDir.exists() && updatesDir.isDirectory()) {
                File[] files = updatesDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        if (f != null && f.isFile()) f.delete();
                    }
                }
            }
        } catch (Exception ignored) {}
        call.resolve();
    }

    private JSObject launchInstallOrAskPermission(Context ctx, File apkFile) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            emitProgress(100, apkFile.length(), apkFile.length(), "permission_required");
            Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            permIntent.setData(Uri.parse("package:" + ctx.getPackageName()));
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(permIntent);
            ret.put("status", "permission_required");
            return ret;
        }

        emitProgress(100, apkFile.length(), apkFile.length(), "installing");
        startInstallerActivity(ctx, apkFile);
        ret.put("status", "installing");
        return ret;
    }

    private void startInstallerActivity(Context ctx, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        ctx.startActivity(installIntent);
    }

    private void downloadVerifiedApk(String initialUrl, File outFile) throws IOException {
        String currentUrl = initialUrl;
        HttpURLConnection conn = null;

        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            URL url = new URL(currentUrl);
            if (!isAllowedDownloadUrl(url, hop == 0)) {
                throw new IOException("Serveur de téléchargement non autorisé.");
            }

            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(20_000);
            conn.setReadTimeout(45_000);
            conn.setRequestProperty("User-Agent", "Mizan-Android-Updater/1.0");
            conn.setRequestProperty("Accept", "application/octet-stream");
            conn.connect();

            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                conn = null;
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("Redirection de téléchargement invalide.");
                }
                currentUrl = new URL(url, location).toString();
                continue;
            }

            if (code != HttpURLConnection.HTTP_OK) {
                conn.disconnect();
                throw new IOException("Erreur serveur GitHub (HTTP " + code + ").");
            }
            break;
        }

        if (conn == null) {
            throw new IOException("Trop de redirections lors du téléchargement.");
        }

        try {
            long totalBytes = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                ? conn.getContentLengthLong()
                : conn.getContentLength();
            if (totalBytes > MAX_APK_BYTES) {
                throw new IOException("Fichier APK trop volumineux.");
            }

            long downloaded = 0L;
            int lastPct = -1;
            long lastEmitAt = 0L;

            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 FileOutputStream out = new FileOutputStream(outFile)) {
                byte[] buf = new byte[16 * 1024];
                int read;
                while ((read = in.read(buf)) != -1) {
                    downloaded += read;
                    if (downloaded > MAX_APK_BYTES) {
                        throw new IOException("Taille maximale dépassée.");
                    }
                    out.write(buf, 0, read);

                    int pct = totalBytes > 0
                        ? (int) Math.min(99L, (downloaded * 100L) / totalBytes)
                        : -1;
                    long now = System.currentTimeMillis();
                    if (pct != lastPct && (now - lastEmitAt >= 120L || pct == 99)) {
                        lastPct = pct;
                        lastEmitAt = now;
                        emitProgress(pct, downloaded, totalBytes, "downloading");
                    }
                }
                out.flush();
            }

            if (downloaded < MIN_APK_BYTES) {
                throw new IOException("Téléchargement incomplet.");
            }
        } finally {
            conn.disconnect();
        }
    }

    private boolean isAllowedInitialUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.length() > 300) return false;
        try {
            return isAllowedDownloadUrl(new URL(rawUrl), true);
        } catch (Exception ex) {
            return false;
        }
    }

    private boolean isAllowedDownloadUrl(URL url, boolean isInitial) {
        if (url == null || !"https".equalsIgnoreCase(url.getProtocol())) return false;
        String host = url.getHost() != null ? url.getHost().toLowerCase(Locale.ROOT) : "";
        String path = url.getPath() != null ? url.getPath() : "";

        if (isInitial) {
            boolean isCloudflareMirror = "mizan-dl.zaram-abonnements.workers.dev".equals(host)
                && "/Mizan.apk".equals(path);
            boolean isGithubRelease = "github.com".equals(host)
                && path.startsWith("/mouhametsow-hue/Mizan/releases/");
            return isCloudflareMirror || isGithubRelease;
        }

        if ("mizan-dl.zaram-abonnements.workers.dev".equals(host)) {
            return "/Mizan.apk".equals(path);
        }
        if ("github.com".equals(host)) {
            return path.startsWith("/mouhametsow-hue/Mizan/releases/");
        }
        return "objects.githubusercontent.com".equals(host)
            || "release-assets.githubusercontent.com".equals(host)
            || "github-releases.githubusercontent.com".equals(host);
    }

    private boolean isValidMizanApk(Context ctx, File file) {
        if (file == null || !file.exists() || file.length() < MIN_APK_BYTES || file.length() > MAX_APK_BYTES) {
            return false;
        }
        // Vérification de l'en-tête ZIP/APK (PK\x03\x04)
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] header = new byte[4];
            if (fis.read(header) != 4
                || header[0] != 0x50
                || header[1] != 0x4B
                || header[2] != 0x03
                || header[3] != 0x04) {
                return false;
            }
        } catch (Exception ex) {
            return false;
        }

        // Vérification que le paquet APK appartient bien à com.mizan.app
        try {
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? pm.getPackageArchiveInfo(file.getAbsolutePath(), PackageManager.PackageInfoFlags.of(0))
                : pm.getPackageArchiveInfo(file.getAbsolutePath(), 0);
            return info != null && ctx.getPackageName().equals(info.packageName);
        } catch (Exception ex) {
            return false;
        }
    }

    private void emitProgress(int percent, long downloadedBytes, long totalBytes, String stage) {
        JSObject data = new JSObject();
        data.put("percent", percent);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
        data.put("stage", stage);
        notifyListeners("downloadProgress", data);
    }
}
