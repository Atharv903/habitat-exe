package com.atharv.habitat.widgets;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * SharedPreferences-backed offline-first store for HABITAT.EXE home-screen widgets.
 *
 * Holds:
 * - The latest habit/theme/heatmap snapshot synced from JS.
 * - A queue of pending toggle/increment actions tapped directly on home-screen widgets,
 *   drained and replayed into Zustand/Firestore when the app opens or resumes.
 * - Per-widget habitId bindings for the 2x2 Single Habit widget.
 */
public final class HabitatWidgetStore {
    public static final String PREFS = "habitat_widgets_v1";
    public static final String KEY_SNAPSHOT = "snapshot_json";
    public static final String KEY_PENDING = "pending_actions_json";
    public static final String KEY_SINGLE_HABIT_PREFIX = "single_habit_";

    private static final Object LOCK = new Object();

    private HabitatWidgetStore() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static void saveSnapshot(Context ctx, String json) {
        if (ctx == null) return;
        synchronized (LOCK) {
            SharedPreferences.Editor ed = prefs(ctx).edit();
            if (json == null || json.trim().isEmpty()) {
                ed.remove(KEY_SNAPSHOT);
            } else {
                ed.putString(KEY_SNAPSHOT, json);
            }
            ed.apply();
        }
    }

    public static JSONObject loadSnapshot(Context ctx) {
        if (ctx == null) return null;
        synchronized (LOCK) {
            String raw = prefs(ctx).getString(KEY_SNAPSHOT, null);
            if (raw == null || raw.trim().isEmpty()) {
                return null;
            }
            try {
                return new JSONObject(raw);
            } catch (Exception ignored) {
                return null;
            }
        }
    }

    public static String drainPendingActionsJson(Context ctx) {
        if (ctx == null) return "[]";
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            String raw = p.getString(KEY_PENDING, "[]");
            p.edit().putString(KEY_PENDING, "[]").commit();
            if (raw == null || raw.trim().isEmpty()) {
                return "[]";
            }
            try {
                JSONArray arr = new JSONArray(raw);
                return arr.toString();
            } catch (Exception ignored) {
                return "[]";
            }
        }
    }

    public static void enqueueAction(Context ctx, String type, String habitId, String dateKey) {
        if (ctx == null || habitId == null || habitId.isEmpty()) return;
        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            JSONArray arr;
            try {
                arr = new JSONArray(p.getString(KEY_PENDING, "[]"));
            } catch (Exception ignored) {
                arr = new JSONArray();
            }
            try {
                JSONObject item = new JSONObject();
                item.put("id", UUID.randomUUID().toString());
                item.put("type", "increment".equals(type) ? "increment" : "toggle");
                item.put("habitId", habitId);
                item.put("dateKey", dateKey == null ? "" : dateKey);
                item.put("ts", System.currentTimeMillis());
                arr.put(item);
                p.edit().putString(KEY_PENDING, arr.toString()).commit();
            } catch (Exception ignored) {
                // Keep store resilient on malformed JSON.
            }
        }
    }

    public static void setSingleWidgetHabitId(Context ctx, int appWidgetId, String habitId) {
        if (ctx == null) return;
        synchronized (LOCK) {
            SharedPreferences.Editor ed = prefs(ctx).edit();
            String key = KEY_SINGLE_HABIT_PREFIX + appWidgetId;
            if (habitId == null || habitId.trim().isEmpty()) {
                ed.remove(key);
            } else {
                ed.putString(key, habitId);
            }
            ed.apply();
        }
    }

    public static String getSingleWidgetHabitId(Context ctx, int appWidgetId) {
        if (ctx == null) return null;
        synchronized (LOCK) {
            String value = prefs(ctx).getString(KEY_SINGLE_HABIT_PREFIX + appWidgetId, null);
            return (value == null || value.trim().isEmpty()) ? null : value;
        }
    }

    public static void clearSingleWidgetHabitId(Context ctx, int appWidgetId) {
        if (ctx == null) return;
        synchronized (LOCK) {
            prefs(ctx).edit().remove(KEY_SINGLE_HABIT_PREFIX + appWidgetId).apply();
        }
    }

    /**
     * Applies an immediate local toggle/increment to the cached snapshot so the home
     * screen reflects the tap with zero latency even while offline or app-killed,
     * and enqueues the matching action for JS/Firebase replay.
     *
     * Returns JSON: { "ok": boolean, "allDone": boolean, "milestone": boolean, "completed": boolean }
     */
    public static JSONObject applyLocalToggleOrIncrement(
        Context ctx,
        String habitId,
        boolean increment
    ) {
        JSONObject result = new JSONObject();
        try {
            result.put("ok", false);
            result.put("allDone", false);
            result.put("milestone", false);
            result.put("completed", false);
        } catch (Exception ignored) {}

        if (ctx == null || habitId == null || habitId.trim().isEmpty()) {
            return result;
        }

        synchronized (LOCK) {
            SharedPreferences p = prefs(ctx);
            String raw = p.getString(KEY_SNAPSHOT, null);
            if (raw == null || raw.trim().isEmpty()) {
                return result;
            }

            try {
                JSONObject snapshot = new JSONObject(raw);
                JSONArray habits = snapshot.optJSONArray("habits");
                if (habits == null) {
                    return result;
                }

                JSONObject targetHabit = null;
                for (int i = 0; i < habits.length(); i++) {
                    JSONObject h = habits.optJSONObject(i);
                    if (h != null && habitId.equals(h.optString("id", ""))) {
                        targetHabit = h;
                        break;
                    }
                }
                if (targetHabit == null) {
                    return result;
                }

                int prevCompletedCount = snapshot.optInt("completedCount", 0);
                int prevTotalCount = snapshot.optInt("totalCount", 0);
                boolean wasAllDone = prevTotalCount > 0 && prevCompletedCount >= prevTotalCount;

                String type = targetHabit.optString("type", "boolean");
                boolean wasCompleted = targetHabit.optBoolean("completed", false);
                int oldValue = Math.max(0, targetHabit.optInt("value", wasCompleted ? 1 : 0));
                int target = Math.max(1, targetHabit.optInt("target", 1));
                int oldStreak = Math.max(0, targetHabit.optInt("streak", 0));

                int newValue;
                boolean nowCompleted;
                boolean isCountLike = "count".equals(type) || "timer".equals(type);

                if (increment && isCountLike) {
                    newValue = oldValue + 1;
                    nowCompleted = newValue >= target;
                } else if (increment) {
                    // Fallback if increment is sent for a boolean/checklist habit
                    nowCompleted = !wasCompleted;
                    newValue = nowCompleted ? target : 0;
                } else {
                    nowCompleted = !wasCompleted;
                    newValue = nowCompleted ? target : 0;
                }

                int newStreak = oldStreak;
                if (!wasCompleted && nowCompleted) {
                    newStreak = oldStreak + 1;
                } else if (wasCompleted && !nowCompleted) {
                    newStreak = Math.max(0, oldStreak - 1);
                }

                targetHabit.put("completed", nowCompleted);
                targetHabit.put("value", newValue);
                targetHabit.put("streak", newStreak);
                if (nowCompleted) {
                    targetHabit.put("skipped", false);
                }

                // Recalculate today's completed/total & bestStreak from the habits array.
                int completedCount = 0;
                int totalCount = 0;
                int bestStreak = 0;
                for (int i = 0; i < habits.length(); i++) {
                    JSONObject h = habits.optJSONObject(i);
                    if (h == null) continue;
                    int s = Math.max(0, h.optInt("streak", 0));
                    if (s > bestStreak) {
                        bestStreak = s;
                    }
                    boolean skipped = h.optBoolean("skipped", false);
                    boolean done = h.optBoolean("completed", false);
                    if (!skipped) {
                        totalCount++;
                        if (done) {
                            completedCount++;
                        }
                    }
                }

                snapshot.put("completedCount", completedCount);
                snapshot.put("totalCount", totalCount);
                snapshot.put("bestStreak", bestStreak);
                snapshot.put("updatedAt", System.currentTimeMillis());

                // Update today's heatmap bucket (matching dateKey, or last entry).
                String dateKey = snapshot.optString("dateKey", "");
                JSONArray heatmap = snapshot.optJSONArray("heatmap");
                if (heatmap != null && heatmap.length() > 0) {
                    JSONObject todayCell = null;
                    for (int i = heatmap.length() - 1; i >= 0; i--) {
                        JSONObject cell = heatmap.optJSONObject(i);
                        if (cell == null) continue;
                        if (!dateKey.isEmpty() && dateKey.equals(cell.optString("dateKey", ""))) {
                            todayCell = cell;
                            break;
                        }
                    }
                    if (todayCell == null) {
                        todayCell = heatmap.optJSONObject(heatmap.length() - 1);
                    }
                    if (todayCell != null) {
                        double ratio = totalCount > 0
                            ? Math.min(1.0, (double) completedCount / (double) totalCount)
                            : 0.0;
                        todayCell.put("completed", completedCount);
                        todayCell.put("total", totalCount);
                        todayCell.put("ratio", ratio);
                    }
                }

                p.edit().putString(KEY_SNAPSHOT, snapshot.toString()).commit();

                // Enqueue matching action for JS/Firebase replay.
                enqueueAction(ctx, increment ? "increment" : "toggle", habitId, dateKey);

                boolean milestone = !wasCompleted && nowCompleted && isMilestoneStreak(newStreak);
                boolean allDone = !wasAllDone && totalCount > 0 && completedCount >= totalCount;

                result.put("ok", true);
                result.put("allDone", allDone);
                result.put("milestone", milestone);
                result.put("completed", nowCompleted);
                return result;
            } catch (Exception ignored) {
                return result;
            }
        }
    }

    private static boolean isMilestoneStreak(int streak) {
        return streak == 7
            || streak == 14
            || streak == 21
            || streak == 30
            || streak == 50
            || (streak > 0 && streak % 100 == 0);
    }
}
