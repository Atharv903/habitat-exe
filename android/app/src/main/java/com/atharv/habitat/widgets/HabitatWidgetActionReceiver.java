package com.atharv.habitat.widgets;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import org.json.JSONObject;

/**
 * Handles direct home-screen widget tap actions (toggle / increment / refresh) and
 * system lifecycle broadcasts (boot, package update, date/timezone change).
 *
 * Updates the local snapshot cache immediately and redraws all widgets for
 * zero-latency offline-first feedback, while firing optional tactile haptics.
 */
public class HabitatWidgetActionReceiver extends BroadcastReceiver {
    public static final String ACTION_TOGGLE_HABIT = "com.atharv.habitat.widget.TOGGLE_HABIT";
    public static final String ACTION_INCREMENT_HABIT = "com.atharv.habitat.widget.INCREMENT_HABIT";
    public static final String ACTION_REFRESH = "com.atharv.habitat.widget.REFRESH";
    public static final String EXTRA_HABIT_ID = "habit_id";
    public static final String EXTRA_WIDGET_ID = "widget_id";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null || intent.getAction() == null) return;
        String action = intent.getAction();

        if (ACTION_TOGGLE_HABIT.equals(action) || ACTION_INCREMENT_HABIT.equals(action)) {
            String habitId = intent.getStringExtra(EXTRA_HABIT_ID);
            if (habitId == null || habitId.trim().isEmpty()) return;

            boolean increment = ACTION_INCREMENT_HABIT.equals(action);
            JSONObject res = HabitatWidgetStore.applyLocalToggleOrIncrement(
                context,
                habitId,
                increment
            );

            // Immediately redraw all widgets with the updated snapshot.
            HabitatWidgetRenderer.refreshAll(context);

            // Fire crisp haptic pulse when completing or celebrating a milestone/all-done.
            if (res.optBoolean("ok", false)) {
                boolean celebratory = res.optBoolean("milestone", false)
                    || res.optBoolean("allDone", false);
                if (celebratory || res.optBoolean("completed", false) || increment) {
                    maybeVibrate(context, celebratory);
                }
            }
            return;
        }

        if (ACTION_REFRESH.equals(action)
            || Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || Intent.ACTION_DATE_CHANGED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            HabitatWidgetRenderer.refreshAll(context);
        }
    }

    private static void maybeVibrate(Context ctx, boolean celebratory) {
        try {
            JSONObject snapshot = HabitatWidgetStore.loadSnapshot(ctx);
            if (snapshot != null && !snapshot.optBoolean("hapticsEnabled", true)) {
                return;
            }
            int sysHaptic = Settings.System.getInt(
                ctx.getContentResolver(),
                Settings.System.HAPTIC_FEEDBACK_ENABLED,
                1
            );
            if (sysHaptic == 0) {
                return;
            }

            Vibrator vibrator = resolveVibrator(ctx);
            if (vibrator == null || !vibrator.hasVibrator()) {
                return;
            }

            if (celebratory) {
                long[] timings = new long[] { 0L, 28L, 45L, 42L };
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    if (vibrator.hasAmplitudeControl()) {
                        int[] amps = new int[] { 0, 180, 0, 220 };
                        vibrator.vibrate(VibrationEffect.createWaveform(timings, amps, -1));
                    } else {
                        vibrator.vibrate(VibrationEffect.createWaveform(timings, -1));
                    }
                } else {
                    vibrator.vibrate(timings, -1);
                }
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    int amp = vibrator.hasAmplitudeControl()
                        ? 140
                        : VibrationEffect.DEFAULT_AMPLITUDE;
                    vibrator.vibrate(VibrationEffect.createOneShot(22L, amp));
                } else {
                    vibrator.vibrate(22L);
                }
            }
        } catch (Throwable ignored) {
            // Never crash a BroadcastReceiver due to device haptic quirks.
        }
    }

    @SuppressWarnings("deprecation")
    private static Vibrator resolveVibrator(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
    }
}
