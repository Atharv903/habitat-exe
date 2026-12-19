package com.atharv.habitat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Capacitor plugin bridging HABITAT.EXE to:
 * 1. Android 16 (API 36) Live Updates (Notification.ProgressStyle + Promoted Ongoing)
 *    for Vivo Origin Island & Android status-bar live chips.
 * 2. Opt-in theme-adaptive, pixel-font interactive overlay reminder capsule.
 */
@CapacitorPlugin(name = "OriginIsland")
public class OriginIslandPlugin extends Plugin {
    private static final String LIVE_CHANNEL_ID = "habitat_live_island";
    private static final int LIVE_NOTIFICATION_ID = 7701;
    private static final int MAX_PROGRESS_SEGMENTS = 12;
    private static final int SEGMENT_LENGTH = 10;
    private static final String PREFS_QUEUE = "habitat_island_queue";
    private static final String KEY_PENDING = "pending_actions";
    private static OriginIslandPlugin activeInstance;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void dispatchNativeAction(
        Context context,
        String action,
        String habitId,
        int nextValue
    ) {
        JSObject payload = new JSObject();
        payload.put("action", action);
        payload.put("habitId", habitId);
        if (nextValue >= 0) {
            payload.put("nextValue", nextValue);
        }

        if (activeInstance != null && activeInstance.getActivity() != null && !activeInstance.getActivity().isFinishing()) {
            activeInstance.notifyListeners("islandAction", payload);
            return;
        }

        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_QUEUE, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING, "[]");
            JSONArray arr = new JSONArray(raw);
            JSONObject item = new JSONObject();
            item.put("action", action);
            item.put("habitId", habitId);
            if (nextValue >= 0) {
                item.put("nextValue", nextValue);
            }
            arr.put(item);
            prefs.edit().putString(KEY_PENDING, arr.toString()).apply();

            // Acknowledge background tap on the notification so the user gets immediate feedback
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                Intent openIntent = new Intent(context, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent pi = PendingIntent.getActivity(
                    context,
                    7700,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                Notification.Builder ack = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(context, LIVE_CHANNEL_ID)
                    : new Notification.Builder(context);
                ack.setSmallIcon(R.drawable.ic_stat_habitat)
                    .setContentTitle("HABITAT.EXE — Checked in ✓")
                    .setContentText("Saved — open app to sync cloud records.")
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setOnlyAlertOnce(true);
                nm.notify(LIVE_NOTIFICATION_ID, ack.build());
            }
        } catch (Exception ignored) {
            // Best effort queue
        }
    }

    private void ensureLiveChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel existing = nm.getNotificationChannel(LIVE_CHANNEL_ID);
        if (existing != null) return;

        NotificationChannel channel = new NotificationChannel(
            LIVE_CHANNEL_ID,
            "Origin Island Live Status",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Live daily habit progress and timers in Origin Island");
        channel.setShowBadge(false);
        nm.createNotificationChannel(channel);
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject());
            return;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        boolean canPostPromoted = false;
        if (Build.VERSION.SDK_INT >= 36 && nm != null) {
            try {
                canPostPromoted = nm.canPostPromotedNotifications();
            } catch (Throwable ignored) {
                canPostPromoted = false;
            }
        }
        boolean notificationsEnabled = false;
        if (nm != null) {
            try {
                notificationsEnabled = nm.areNotificationsEnabled();
            } catch (Throwable ignored) {
                notificationsEnabled = false;
            }
        }
        boolean canDrawOverlays = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                canDrawOverlays = Settings.canDrawOverlays(ctx);
            } catch (Throwable ignored) {
                canDrawOverlays = false;
            }
        }
        JSObject res = new JSObject();
        res.put("androidApi", Build.VERSION.SDK_INT);
        res.put("supportsLiveUpdates", Build.VERSION.SDK_INT >= 36);
        res.put("notificationsEnabled", notificationsEnabled);
        res.put("canPostPromoted", canPostPromoted);
        res.put("canDrawOverlays", canDrawOverlays);
        call.resolve(res);
    }

    private void startSettingsIntent(Context ctx, Intent primary, Intent... fallbacks) {
        Intent[] candidates = new Intent[1 + fallbacks.length];
        candidates[0] = primary;
        System.arraycopy(fallbacks, 0, candidates, 1, fallbacks.length);
        for (Intent intent : candidates) {
            if (intent == null) continue;
            try {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
                return;
            } catch (Exception ignored) {
                // Try next fallback for vendor ROM compatibility (e.g., Vivo OriginOS)
            }
        }
    }

    @PluginMethod
    public void openOverlayPermissionSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            Uri pkgUri = Uri.parse("package:" + ctx.getPackageName());
            Intent primary = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkgUri);
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri);
            startSettingsIntent(ctx, primary, fallback);
        }
        call.resolve();
    }

    @PluginMethod
    public void openPromotedNotificationSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            String pkg = ctx.getPackageName();
            Uri pkgUri = Uri.parse("package:" + pkg);
            Intent appNotif = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
            Intent appDetails = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri);
            if (Build.VERSION.SDK_INT >= 36) {
                Intent promo = new Intent("android.settings.APP_NOTIFICATION_PROMOTION_SETTINGS")
                    .putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                startSettingsIntent(ctx, promo, appNotif, appDetails);
            } else {
                startSettingsIntent(ctx, appNotif, appDetails);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void drainPendingActions(PluginCall call) {
        Context ctx = getContext();
        JSArray out = new JSArray();
        try {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_QUEUE, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_PENDING, "[]");
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                out.put(arr.getJSONObject(i));
            }
            prefs.edit().remove(KEY_PENDING).apply();
        } catch (Exception ignored) {
            // Ignore malformed queue
        }
        JSObject res = new JSObject();
        res.put("actions", out);
        call.resolve(res);
    }

    @PluginMethod
    public void updateLiveIsland(PluginCall call) {
        Context ctx = getContext();
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            call.resolve();
            return;
        }

        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        int doneCount = call.getInt("doneCount", 0);
        int totalCount = call.getInt("totalCount", 0);

        if (!enabled || totalCount <= 0) {
            nm.cancel(LIVE_NOTIFICATION_ID);
            call.resolve();
            return;
        }

        ensureLiveChannel(ctx);

        String nextHabitId = call.getString("nextHabitId", "");
        String nextHabitName = call.getString("nextHabitName", "");
        String nextHabitType = call.getString("nextHabitType", "boolean");
        int nextHabitValue = Math.max(0, call.getInt("nextHabitValue", 0));
        int nextHabitTarget = Math.max(1, call.getInt("nextHabitTarget", 1));
        long timerEndEpochMs = call.getLong("timerEndEpochMs", 0L);
        OriginIslandTheme theme = OriginIslandTheme.fromName(call.getString("theme", "teal"));

        int clampedDone = Math.max(0, Math.min(doneCount, totalCount));
        boolean allClear = clampedDone >= totalCount;
        boolean isCount = "count".equals(nextHabitType) && nextHabitTarget > 1;
        String trimmedName = nextHabitName != null ? nextHabitName.trim() : "";

        // Keep the compact status-bar chip ultra-clean (Android 16 recommends <= 7 chars)
        String chipText = allClear ? "DONE" : (clampedDone + "/" + totalCount);
        String contentTitle = allClear
            ? "All cleared"
            : (!trimmedName.isEmpty() ? trimmedName : "HABITAT.EXE");
        String contentBody;
        if (allClear) {
            contentBody = "All clear · " + clampedDone + "/" + totalCount + " today";
        } else if (isCount) {
            contentBody = nextHabitValue + "/" + nextHabitTarget + " · " + clampedDone + "/" + totalCount + " today";
        } else {
            contentBody = clampedDone + "/" + totalCount + " today · Pending";
        }

        int accentColor = allClear ? theme.islandDone : theme.islandAccent;

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
            ctx,
            7700,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(ctx, LIVE_CHANNEL_ID)
            : new Notification.Builder(ctx);

        builder
            .setSmallIcon(R.drawable.ic_stat_habitat)
            .setContentTitle(contentTitle)
            .setContentText(contentBody)
            .setContentIntent(contentPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setColor(accentColor);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder.setColorized(false);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Icon badgeIcon = buildIslandBadgeIcon(ctx, theme, allClear);
            if (badgeIcon != null) {
                builder.setLargeIcon(badgeIcon);
            }
        }

        if (timerEndEpochMs > System.currentTimeMillis()) {
            builder.setWhen(timerEndEpochMs);
            builder.setUsesChronometer(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                builder.setChronometerCountDown(true);
            }
        }

        // Request Android 16 Promoted Ongoing status (Live Updates / Origin Island)
        Bundle extras = new Bundle();
        extras.putBoolean("android.requestPromotedOngoing", true);
        builder.addExtras(extras);

        if (Build.VERSION.SDK_INT >= 36) {
            Api36Helper.applyProgressStyle(builder, ctx, theme, clampedDone, totalCount, allClear, chipText);
        } else {
            builder.setProgress(totalCount, clampedDone, false);
        }

        // Quiet settled state when all routines are complete; otherwise up to 2 balanced actions
        if (!allClear && nextHabitId != null && !nextHabitId.isEmpty()) {
            int nextValue = Math.min(nextHabitTarget, nextHabitValue + 1);
            Intent actIntent = new Intent(ctx, OriginIslandActionReceiver.class);
            actIntent.setAction(
                isCount ? OriginIslandActionReceiver.ACTION_STEP : OriginIslandActionReceiver.ACTION_DONE
            );
            actIntent.putExtra(OriginIslandActionReceiver.EXTRA_HABIT_ID, nextHabitId);
            if (isCount) {
                actIntent.putExtra(OriginIslandActionReceiver.EXTRA_NEXT_VALUE, nextValue);
            }
            PendingIntent actPi = PendingIntent.getBroadcast(
                ctx,
                7702,
                actIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            String primaryLabel = (isCount && nextValue < nextHabitTarget)
                ? ("+1 (" + nextValue + "/" + nextHabitTarget + ")")
                : "Done";
            builder.addAction(
                new Notification.Action.Builder(null, primaryLabel, actPi).build()
            );
            builder.addAction(
                new Notification.Action.Builder(null, "Open", contentPi).build()
            );
        }

        try {
            nm.notify(LIVE_NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // Notification permission not yet granted
        }
        call.resolve();
    }

    /**
     * Isolates Android 16 (API 36+) Notification.ProgressStyle references so older
     * Android runtimes never fail class verification when loading OriginIslandPlugin.
     */
    private static final class Api36Helper {
        private Api36Helper() {}

        static void applyProgressStyle(
            Notification.Builder builder,
            Context ctx,
            OriginIslandTheme theme,
            int doneCount,
            int totalCount,
            boolean allClear,
            String chipText
        ) {
            int safeTotal = Math.max(1, totalCount);
            int segCount = Math.max(1, Math.min(safeTotal, MAX_PROGRESS_SEGMENTS));
            int maxProgress = segCount * SEGMENT_LENGTH;
            int filledSegs;
            int progress;
            if (allClear) {
                filledSegs = segCount;
                progress = maxProgress;
            } else if (doneCount <= 0) {
                filledSegs = 0;
                progress = 0;
            } else {
                int scaled = Math.round((doneCount * (float) segCount) / safeTotal);
                filledSegs = Math.max(0, Math.min(segCount - 1, scaled));
                progress = Math.max(0, Math.min(maxProgress - 1, Math.round((doneCount * (float) maxProgress) / safeTotal)));
            }

            List<Notification.ProgressStyle.Segment> segments = new ArrayList<>(segCount);
            for (int i = 0; i < segCount; i++) {
                int color;
                if (allClear || i < filledSegs) {
                    color = theme.islandDone;
                } else if (i == filledSegs) {
                    color = theme.islandAccent;
                } else {
                    color = theme.islandPipEmpty;
                }
                segments.add(
                    new Notification.ProgressStyle.Segment(SEGMENT_LENGTH).setColor(color)
                );
            }

            Notification.ProgressStyle style = new Notification.ProgressStyle()
                .setStyledByProgress(false)
                .setProgressIndeterminate(false)
                .setProgressSegments(segments)
                .setProgress(progress);

            if (segCount > 1) {
                List<Notification.ProgressStyle.Point> points = new ArrayList<>(segCount - 1);
                for (int i = 1; i < segCount; i++) {
                    int pos = i * SEGMENT_LENGTH;
                    int pointColor = (allClear || pos <= progress) ? theme.islandDone : theme.islandStroke;
                    points.add(new Notification.ProgressStyle.Point(pos).setColor(pointColor));
                }
                style.setProgressPoints(points);
            }

            try {
                Icon tracker = Icon.createWithResource(ctx, R.drawable.ic_stat_habitat);
                tracker.setTint(allClear ? theme.islandDone : theme.islandAccent);
                style.setProgressTrackerIcon(tracker);
            } catch (Throwable ignored) {
                // Optional tracker icon — continue without it if resource tinting fails
            }

            builder.setStyle(style);
            builder.setShortCriticalText(chipText);
        }
    }

    /**
     * Renders a clean, theme-matched rounded CRT badge for the notification's
     * largeIcon slot on dark OriginOS surfaces.
     */
    private Icon buildIslandBadgeIcon(Context ctx, OriginIslandTheme theme, boolean allClear) {
        try {
            int size = Math.max(64, Math.round(40f * ctx.getResources().getDisplayMetrics().density));
            Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);

            float strokeWidth = Math.max(2f, size * 0.03f);
            float inset = strokeWidth / 2f;
            float radius = size * 0.24f;
            RectF rect = new RectF(inset, inset, size - inset, size - inset);

            Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
            fill.setColor(theme.islandBg);
            fill.setStyle(Paint.Style.FILL);
            canvas.drawRoundRect(rect, radius, radius, fill);

            Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
            stroke.setColor(theme.islandStroke);
            stroke.setStyle(Paint.Style.STROKE);
            stroke.setStrokeWidth(strokeWidth);
            canvas.drawRoundRect(rect, radius, radius, stroke);

            Drawable icon = ctx.getDrawable(R.drawable.ic_stat_habitat);
            if (icon != null) {
                Drawable mutated = icon.mutate();
                mutated.setTint(allClear ? theme.islandDone : theme.islandAccent);
                int pad = Math.round(size * 0.24f);
                mutated.setBounds(pad, pad, size - pad, size - pad);
                mutated.draw(canvas);
            }

            return Icon.createWithBitmap(bmp);
        } catch (Throwable ignored) {
            return null;
        }
    }

    @PluginMethod
    public void showReminderCapsule(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        String habitId = call.getString("habitId", "");
        String habitName = call.getString("habitName", "Habit");
        String habitType = call.getString("habitType", "boolean");
        int value = call.getInt("value", 0);
        int target = Math.max(1, call.getInt("target", 1));
        String subtitle = call.getString("subtitle", "Scheduled now");
        String theme = call.getString("theme", "teal");
        int autoCollapseMs = call.getInt("autoCollapseMs", 4500);

        OriginIslandOverlayController.getInstance().show(
            ctx,
            habitId,
            habitName,
            habitType,
            value,
            target,
            subtitle,
            theme,
            autoCollapseMs,
            (action, id, nextValue) -> dispatchNativeAction(ctx, action, id, nextValue)
        );
        call.resolve();
    }
}
