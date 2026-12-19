package com.atharv.habitat;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native in-app APK updater plugin for HABITAT.EXE.
 *
 * Downloads signed release APKs over HTTPS (following up to 5 HTTPS-only
 * redirects) into app cache, validates ZIP/APK integrity, checks Android 8+
 * unknown-app-source install permission, and hands off installation to the
 * system package installer via FileProvider.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String UPDATES_DIR = "updates";
    private static final String APK_FILENAME = "habitat-update.apk";
    private static final String PART_FILENAME = "habitat-update.apk.part";
    private static final String APK_MIME_TYPE = "application/vnd.android.package-archive";
    private static final int MAX_REDIRECTS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int BUFFER_SIZE = 16 * 1024;
    private static final long MIN_APK_BYTES = 100L * 1024L;
    private static final long PROGRESS_THROTTLE_MS = 150L;
    private static final int PROGRESS_PERCENT_STEP = 2;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean isDownloading = new AtomicBoolean(false);

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getInstalledVersion(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable.");
            return;
        }
        try {
            PackageManager pm = ctx.getPackageManager();
            String pkg = ctx.getPackageName();
            PackageInfo info;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                info = pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0));
            } else {
                info = pm.getPackageInfo(pkg, 0);
            }
            long versionCode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                versionCode = info.getLongVersionCode();
            } else {
                //noinspection deprecation
                versionCode = info.versionCode;
            }
            JSObject result = new JSObject();
            result.put("versionName", info.versionName != null ? info.versionName : "0.0.0");
            result.put("versionCode", versionCode);
            call.resolve(result);
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Failed to read installed package version: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable.");
            return;
        }
        JSObject result = new JSObject();
        result.put("allowed", canRequestPackageInstalls(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            JSObject result = new JSObject();
            result.put("opened", false);
            call.resolve(result);
            return;
        }

        Uri packageUri = Uri.parse("package:" + ctx.getPackageName());
        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, packageUri);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            ctx.startActivity(intent);
            JSObject result = new JSObject();
            result.put("opened", true);
            call.resolve(result);
        } catch (ActivityNotFoundException | SecurityException e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
                JSObject result = new JSObject();
                result.put("opened", true);
                result.put("fallback", true);
                call.resolve(result);
            } catch (ActivityNotFoundException | SecurityException fallbackErr) {
                call.reject("Unable to open install permission settings: " + fallbackErr.getMessage(), fallbackErr);
            }
        }
    }

    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final String url = rawUrl != null ? rawUrl.trim() : "";
        if (url.isEmpty() || !isHttpsUrl(url)) {
            call.reject("Update URL must be a non-empty https:// URL.");
            return;
        }

        final Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable.");
            return;
        }
        final Context appCtx = ctx.getApplicationContext();

        if (!isDownloading.compareAndSet(false, true)) {
            call.reject("An update download is already in progress.");
            return;
        }

        executor.execute(() -> {
            File apkFile = getApkFile(appCtx);
            File partFile = getPartFile(appCtx);
            try {
                File updatesDir = apkFile.getParentFile();
                if (updatesDir != null && !updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("Failed to create updates cache directory.");
                }

                // Clear any stale download before starting.
                safeDelete(apkFile);
                safeDelete(partFile);

                long totalBytes = downloadWithHttpsRedirects(url, partFile);

                if (!isValidApkFile(partFile)) {
                    safeDelete(partFile);
                    throw new IOException("Downloaded file is invalid or incomplete APK.");
                }

                if (!partFile.renameTo(apkFile)) {
                    safeDelete(partFile);
                    throw new IOException("Failed to finalize downloaded APK file.");
                }

                long finalSize = apkFile.length();
                if (!canRequestPackageInstalls(appCtx)) {
                    emitProgress("permission_required", 100, finalSize, totalBytes > 0 ? totalBytes : finalSize);
                    JSObject result = new JSObject();
                    result.put("status", "permission_required");
                    result.put("fileReady", true);
                    call.resolve(result);
                    return;
                }

                launchInstaller(appCtx, apkFile);
                emitProgress("installing", 100, finalSize, totalBytes > 0 ? totalBytes : finalSize);
                JSObject result = new JSObject();
                result.put("status", "installing");
                call.resolve(result);
            } catch (Exception e) {
                safeDelete(partFile);
                call.reject("Update download failed: " + e.getMessage(), e);
            } finally {
                isDownloading.set(false);
            }
        });
    }

    @PluginMethod
    public void installCachedUpdate(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable.");
            return;
        }
        Context appCtx = ctx.getApplicationContext();
        File apkFile = getApkFile(appCtx);

        if (!apkFile.exists() || !isValidApkFile(apkFile)) {
            safeDelete(apkFile);
            call.reject("No valid cached update APK found.");
            return;
        }

        long size = apkFile.length();
        if (!canRequestPackageInstalls(appCtx)) {
            emitProgress("permission_required", 100, size, size);
            JSObject result = new JSObject();
            result.put("status", "permission_required");
            result.put("fileReady", true);
            call.resolve(result);
            return;
        }

        try {
            launchInstaller(appCtx, apkFile);
            emitProgress("installing", 100, size, size);
            JSObject result = new JSObject();
            result.put("status", "installing");
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Failed to launch package installer: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void clearCachedUpdate(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable.");
            return;
        }
        Context appCtx = ctx.getApplicationContext();
        safeDelete(getApkFile(appCtx));
        safeDelete(getPartFile(appCtx));
        JSObject result = new JSObject();
        result.put("cleared", true);
        call.resolve(result);
    }

    private long downloadWithHttpsRedirects(String initialUrl, File targetPartFile) throws IOException {
        String currentUrl = initialUrl;
        HttpURLConnection conn = null;

        try {
            for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
                if (!isHttpsUrl(currentUrl)) {
                    throw new IOException("Refusing non-HTTPS update URL.");
                }
                URL urlObj = new URL(currentUrl);
                if (!"https".equalsIgnoreCase(urlObj.getProtocol())) {
                    throw new IOException("Refusing non-HTTPS redirect protocol.");
                }

                conn = (HttpURLConnection) urlObj.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");
                conn.connect();

                int code = conn.getResponseCode();
                if (isRedirectCode(code)) {
                    if (hop == MAX_REDIRECTS) {
                        throw new IOException("Too many redirects while downloading update.");
                    }
                    String location = conn.getHeaderField("Location");
                    if (location == null || location.trim().isEmpty()) {
                        throw new IOException("Redirect response missing Location header.");
                    }
                    URL nextUrl = new URL(urlObj, location.trim());
                    if (!"https".equalsIgnoreCase(nextUrl.getProtocol())) {
                        throw new IOException("Refusing redirect to non-HTTPS URL.");
                    }
                    currentUrl = nextUrl.toString();
                    conn.disconnect();
                    conn = null;
                    continue;
                }

                if (code != HttpURLConnection.HTTP_OK) {
                    throw new IOException("Server returned HTTP " + code + " while downloading update.");
                }

                long totalBytes = getContentLengthLongCompat(conn);
                long downloadedBytes = 0L;
                int lastEmittedPercent = -1;
                long lastEmitTime = 0L;

                emitProgress("downloading", 0, 0L, totalBytes);
                lastEmittedPercent = 0;
                lastEmitTime = System.currentTimeMillis();

                byte[] buffer = new byte[BUFFER_SIZE];
                try (
                    InputStream in = new BufferedInputStream(conn.getInputStream(), BUFFER_SIZE);
                    FileOutputStream out = new FileOutputStream(targetPartFile)
                ) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        downloadedBytes += read;

                        int percent = totalBytes > 0
                            ? (int) Math.min(100L, (downloadedBytes * 100L) / totalBytes)
                            : 0;
                        long now = System.currentTimeMillis();
                        boolean percentStepReached =
                            totalBytes > 0 && (percent - lastEmittedPercent) >= PROGRESS_PERCENT_STEP;
                        boolean timeElapsed = (now - lastEmitTime) >= PROGRESS_THROTTLE_MS;

                        if (percentStepReached || timeElapsed) {
                            emitProgress("downloading", percent, downloadedBytes, totalBytes);
                            lastEmittedPercent = percent;
                            lastEmitTime = now;
                        }
                    }
                    out.flush();
                }

                emitProgress("downloading", 100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);
                return totalBytes > 0 ? totalBytes : downloadedBytes;
            }

            throw new IOException("Exceeded maximum redirect hops.");
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void launchInstaller(Context ctx, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, APK_MIME_TYPE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
    }

    private void emitProgress(String phase, int percent, long downloadedBytes, long totalBytes) {
        JSObject data = new JSObject();
        data.put("phase", phase);
        data.put("percent", percent);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
        notifyListeners("updateProgress", data);
    }

    private boolean canRequestPackageInstalls(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return true;
        }
        return ctx.getPackageManager().canRequestPackageInstalls();
    }

    private boolean isValidApkFile(File file) {
        if (file == null || !file.isFile() || file.length() < MIN_APK_BYTES) {
            return false;
        }
        byte[] header = new byte[2];
        try (FileInputStream fis = new FileInputStream(file)) {
            int read = fis.read(header);
            return read == 2 && header[0] == 0x50 && header[1] == 0x4B;
        } catch (IOException e) {
            return false;
        }
    }

    private File getApkFile(Context ctx) {
        return new File(new File(ctx.getCacheDir(), UPDATES_DIR), APK_FILENAME);
    }

    private File getPartFile(Context ctx) {
        return new File(new File(ctx.getCacheDir(), UPDATES_DIR), PART_FILENAME);
    }

    private void safeDelete(File file) {
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private boolean isHttpsUrl(String url) {
        return url != null && url.toLowerCase(Locale.US).startsWith("https://");
    }

    private boolean isRedirectCode(int code) {
        return (
            code == HttpURLConnection.HTTP_MOVED_PERM ||
            code == HttpURLConnection.HTTP_MOVED_TEMP ||
            code == HttpURLConnection.HTTP_SEE_OTHER ||
            code == 307 ||
            code == 308
        );
    }

    private long getContentLengthLongCompat(HttpURLConnection conn) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            return conn.getContentLengthLong();
        }
        return conn.getContentLength();
    }
}
