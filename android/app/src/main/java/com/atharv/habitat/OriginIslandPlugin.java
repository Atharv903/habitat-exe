package com.atharv.habitat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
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
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        boolean canPostPromoted = false;
        if (Build.VERSION.SDK_INT >= 36 && nm != null) {
            try {
                canPostPromoted = nm.canPostPromotedNotifications();
            } catch (Throwable ignored) {
                canPostPromoted = false;
            }
        }
        boolean notificationsEnabled = nm != null && nm.areNotificationsEnabled();
        JSObject res = new JSObject();
        res.put("androidApi", Build.VERSION.SDK_INT);
        res.put("supportsLiveUpdates", Build.VERSION.SDK_INT >= 36);
        res.put("notificationsEnabled", notificationsEnabled);
        res.put("canPostPromoted", canPostPromoted);
        res.put("canDrawOverlays", Settings.canDrawOverlays(ctx));
        call.resolve(res);
    }

    @PluginMethod
    public void openOverlayPermissionSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception ignored) {
            // Non-fatal
        }
        call.resolve();
    }

    @PluginMethod
    public void openPromotedNotificationSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= 36) {
                intent = new Intent("android.settings.APP_NOTIFICATION_PROMOTION_SETTINGS");
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            } else {
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception ignored) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                fallback.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored2) {
                // Non-fatal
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
        int nextHabitValue = call.getInt("nextHabitValue", 0);
        int nextHabitTarget = Math.max(1, call.getInt("nextHabitTarget", 1));
        long timerEndEpochMs = call.getLong("timerEndEpochMs", 0L);
        OriginIslandTheme theme = OriginIslandTheme.fromName(call.getString("theme", "teal"));

        boolean allClear = doneCount >= totalCount;
        String chipText = allClear ? "ALL ✓" : (doneCount + "/" + totalCount);
        String contentTitle = allClear
            ? "All routines cleared (" + doneCount + "/" + totalCount + ")"
            : (nextHabitName != null && !nextHabitName.isEmpty()
                ? "Next: " + nextHabitName
                : "HABITAT.EXE (" + doneCount + "/" + totalCount + ")");
        String contentBody = allClear
            ? "Quiet corridor — today's switchboard is complete."
            : doneCount + " of " + totalCount + " routines done today";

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
            .setColor(allClear ? theme.accentClean : theme.accentOn);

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
            int pct = Math.max(0, Math.min(100, Math.round((doneCount * 100f) / Math.max(1, totalCount))));
            Notification.ProgressStyle style = new Notification.ProgressStyle()
                .setProgress(pct)
                .addProgressSegment(
                    new Notification.ProgressStyle.Segment(100)
                        .setColor(allClear ? theme.accentClean : theme.accentOn)
                );
            builder.setStyle(style);
            builder.setShortCriticalText(chipText);
        } else {
            builder.setProgress(totalCount, Math.min(doneCount, totalCount), false);
        }

        // Add direct one-tap Done / +1 action for next pending habit
        if (!allClear && nextHabitId != null && !nextHabitId.isEmpty()) {
            boolean isCount = "count".equals(nextHabitType) && nextHabitTarget > 1;
            Intent actIntent = new Intent(ctx, OriginIslandActionReceiver.class);
            actIntent.setAction(
                isCount ? OriginIslandActionReceiver.ACTION_STEP : OriginIslandActionReceiver.ACTION_DONE
            );
            actIntent.putExtra(OriginIslandActionReceiver.EXTRA_HABIT_ID, nextHabitId);
            if (isCount) {
                actIntent.putExtra(
                    OriginIslandActionReceiver.EXTRA_NEXT_VALUE,
                    Math.min(nextHabitTarget, nextHabitValue + 1)
                );
            }
            PendingIntent actPi = PendingIntent.getBroadcast(
                ctx,
                7702,
                actIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            String label = isCount
                ? ("+1 (" + nextHabitValue + "/" + nextHabitTarget + ")")
                : "Done ✓";
            builder.addAction(
                new Notification.Action.Builder(null, label, actPi).build()
            );
        }

        try {
            nm.notify(LIVE_NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // Notification permission not yet granted
        }
        call.resolve();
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
