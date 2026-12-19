package com.atharv.habitat.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.content.res.ResourcesCompat;
import com.atharv.habitat.R;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Renders HABITAT.EXE home-screen widgets using RemoteViews paired with crisp
 * Canvas-rendered bitmaps that use the app's bundled TTF fonts (Pixelify Sans &
 * IBM Plex Mono). Handles loading, signed-out, error, and empty states across
 * all 5 visual themes (teal, terminal, fluorescent, amber, olive).
 */
public final class HabitatWidgetRenderer {
    private static final int MAX_MEDIUM_ROWS = 4;
    private static final int MAX_LARGE_ROWS = 5;
    private static final int MAX_BITMAP_PX = 960;

    private static volatile Typeface cachedPixelFont;

    private enum WidgetState {
        READY,
        LOADING,
        SIGNED_OUT,
        ERROR,
        EMPTY
    }

    private HabitatWidgetRenderer() {}

    public static void refreshAll(Context ctx) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        AppWidgetManager mgr = AppWidgetManager.getInstance(appCtx);
        if (mgr == null) return;

        refreshProvider(appCtx, mgr, SmallProgressWidgetProvider.class, 140, 140, 0);
        refreshProvider(appCtx, mgr, MediumHabitsWidgetProvider.class, 280, 140, 1);
        refreshProvider(appCtx, mgr, LargeHeatmapWidgetProvider.class, 280, 280, 2);
        refreshProvider(appCtx, mgr, SingleHabitWidgetProvider.class, 140, 140, 3);
    }

    private static void refreshProvider(
        Context ctx,
        AppWidgetManager mgr,
        Class<?> providerClass,
        int defaultW,
        int defaultH,
        int kind
    ) {
        try {
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, providerClass));
            if (ids == null || ids.length == 0) return;
            for (int id : ids) {
                Bundle opts = mgr.getAppWidgetOptions(id);
                int w = defaultW;
                int h = defaultH;
                if (opts != null) {
                    int minW = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
                    int minH = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
                    if (minW > 0) w = minW;
                    if (minH > 0) h = minH;
                }
                RemoteViews rv;
                switch (kind) {
                    case 0:
                        rv = buildSmall(ctx, id, w, h);
                        break;
                    case 1:
                        rv = buildMedium(ctx, id, w, h);
                        break;
                    case 2:
                        rv = buildLarge(ctx, id, w, h);
                        break;
                    default:
                        rv = buildSingle(ctx, id, w, h);
                        break;
                }
                mgr.updateAppWidget(id, rv);
            }
        } catch (Throwable ignored) {
            // Keep widget refresh safe if a provider is absent or launcher is busy.
        }
    }

    public static RemoteViews buildSmall(Context ctx, int appWidgetId, int widthDp, int heightDp) {
        JSONObject snapshot = HabitatWidgetStore.loadSnapshot(ctx);
        HabitatWidgetTheme theme = themeFrom(snapshot);
        WidgetState state = resolveState(snapshot);

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_small);
        views.setInt(R.id.widget_root, "setBackgroundColor", theme.surface);
        views.setOnClickPendingIntent(
            R.id.widget_root,
            deepLinkIntent(ctx, "habitat://today", 10000 + appWidgetId)
        );

        int wPx = clampPx(ctx, widthDp > 0 ? widthDp : 140, 120, 320);
        int hPx = clampPx(ctx, heightDp > 0 ? heightDp : 140, 120, 320);
        Bitmap bmp = renderSmallBitmap(ctx, snapshot, theme, state, wPx, hPx);
        views.setImageViewBitmap(R.id.widget_canvas, bmp);
        return views;
    }

    public static RemoteViews buildMedium(Context ctx, int appWidgetId, int widthDp, int heightDp) {
        JSONObject snapshot = HabitatWidgetStore.loadSnapshot(ctx);
        HabitatWidgetTheme theme = themeFrom(snapshot);
        WidgetState state = resolveState(snapshot);

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_medium);
        views.setInt(R.id.widget_root, "setBackgroundColor", theme.surface);
        views.setOnClickPendingIntent(
            R.id.widget_root,
            deepLinkIntent(ctx, "habitat://today", 20000 + appWidgetId)
        );

        int headerW = clampPx(ctx, widthDp > 0 ? widthDp : 280, 200, 460);
        int headerH = clampPx(ctx, 44, 40, 56);
        views.setImageViewBitmap(
            R.id.widget_header_img,
            renderHeaderBitmap(ctx, snapshot, theme, state, headerW, headerH, "TODAY")
        );

        bindHabitRows(ctx, views, snapshot, theme, state, appWidgetId, MAX_MEDIUM_ROWS, 21000);
        return views;
    }

    public static RemoteViews buildLarge(Context ctx, int appWidgetId, int widthDp, int heightDp) {
        JSONObject snapshot = HabitatWidgetStore.loadSnapshot(ctx);
        HabitatWidgetTheme theme = themeFrom(snapshot);
        WidgetState state = resolveState(snapshot);

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_large);
        views.setInt(R.id.widget_root, "setBackgroundColor", theme.surface);
        views.setOnClickPendingIntent(
            R.id.widget_root,
            deepLinkIntent(ctx, "habitat://today", 30000 + appWidgetId)
        );

        int contentW = clampPx(ctx, widthDp > 0 ? widthDp : 280, 200, 460);
        int headerH = clampPx(ctx, 44, 40, 56);
        views.setImageViewBitmap(
            R.id.widget_header_img,
            renderHeaderBitmap(ctx, snapshot, theme, state, contentW, headerH, "HABITAT.EXE")
        );

        bindHabitRows(ctx, views, snapshot, theme, state, appWidgetId, MAX_LARGE_ROWS, 31000);

        int heatmapH = clampPx(ctx, 88, 72, 112);
        views.setImageViewBitmap(
            R.id.widget_heatmap_img,
            renderHeatmapBitmap(ctx, snapshot, theme, state, contentW, heatmapH)
        );
        views.setOnClickPendingIntent(
            R.id.widget_heatmap_img,
            deepLinkIntent(ctx, "habitat://calendar", 32000 + appWidgetId)
        );
        return views;
    }

    public static RemoteViews buildSingle(Context ctx, int appWidgetId, int widthDp, int heightDp) {
        JSONObject snapshot = HabitatWidgetStore.loadSnapshot(ctx);
        HabitatWidgetTheme theme = themeFrom(snapshot);
        WidgetState state = resolveState(snapshot);
        String habitId = HabitatWidgetStore.getSingleWidgetHabitId(ctx, appWidgetId);
        JSONObject habit = findHabit(snapshot, habitId);

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_single);
        views.setInt(R.id.widget_root, "setBackgroundColor", theme.surface);

        int wPx = clampPx(ctx, widthDp > 0 ? widthDp : 140, 120, 320);
        int hPx = clampPx(ctx, heightDp > 0 ? heightDp : 140, 120, 320);
        Bitmap bmp = renderSingleBitmap(ctx, snapshot, habit, habitId, theme, state, wPx, hPx);
        views.setImageViewBitmap(R.id.widget_canvas, bmp);

        if (state == WidgetState.READY && habit != null && habitId != null) {
            views.setOnClickPendingIntent(
                R.id.widget_root,
                deepLinkIntent(ctx, "habitat://habit/" + Uri.encode(habitId), 40000 + appWidgetId)
            );
            String type = habit.optString("type", "boolean");
            boolean completed = habit.optBoolean("completed", false);
            boolean useIncrement = ("count".equals(type) || "timer".equals(type)) && !completed;
            views.setViewVisibility(R.id.widget_action_hit, View.VISIBLE);
            views.setOnClickPendingIntent(
                R.id.widget_action_hit,
                actionIntent(
                    ctx,
                    useIncrement
                        ? HabitatWidgetActionReceiver.ACTION_INCREMENT_HABIT
                        : HabitatWidgetActionReceiver.ACTION_TOGGLE_HABIT,
                    habitId,
                    appWidgetId,
                    41000 + appWidgetId
                )
            );
        } else {
            views.setViewVisibility(R.id.widget_action_hit, View.GONE);
            views.setOnClickPendingIntent(
                R.id.widget_root,
                deepLinkIntent(ctx, "habitat://today", 40000 + appWidgetId)
            );
        }
        return views;
    }

    private static void bindHabitRows(
        Context ctx,
        RemoteViews views,
        JSONObject snapshot,
        HabitatWidgetTheme theme,
        WidgetState state,
        int appWidgetId,
        int maxRows,
        int requestBase
    ) {
        views.removeAllViews(R.id.widget_rows);

        if (state != WidgetState.READY || snapshot == null) {
            views.setViewVisibility(R.id.widget_empty_text, View.VISIBLE);
            views.setTextColor(R.id.widget_empty_text, theme.textMuted);
            views.setTextViewText(R.id.widget_empty_text, stateMessage(state, snapshot));
            return;
        }

        JSONArray habits = snapshot.optJSONArray("habits");
        if (habits == null || habits.length() == 0) {
            views.setViewVisibility(R.id.widget_empty_text, View.VISIBLE);
            views.setTextColor(R.id.widget_empty_text, theme.textMuted);
            views.setTextViewText(R.id.widget_empty_text, "NO HABITS DUE TODAY");
            return;
        }

        views.setViewVisibility(R.id.widget_empty_text, View.GONE);

        int iconPx = clampPx(ctx, 24, 20, 32);
        int count = Math.min(maxRows, habits.length());
        for (int i = 0; i < count; i++) {
            JSONObject habit = habits.optJSONObject(i);
            if (habit == null) continue;
            String id = habit.optString("id", "");
            String name = habit.optString("name", "Habit");
            String type = habit.optString("type", "boolean");
            boolean completed = habit.optBoolean("completed", false);
            boolean skipped = habit.optBoolean("skipped", false);
            int value = Math.max(0, habit.optInt("value", 0));
            int target = Math.max(1, habit.optInt("target", 1));
            int streak = Math.max(0, habit.optInt("streak", 0));
            boolean isCountLike = "count".equals(type) || "timer".equals(type);

            RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_habit_row);
            row.setInt(R.id.row_root, "setBackgroundColor", completed ? theme.surfaceAlt : theme.surface);
            row.setImageViewBitmap(R.id.row_check, renderCheckboxBitmap(theme, completed, skipped, iconPx));
            row.setTextViewText(R.id.row_title, name);
            row.setTextColor(R.id.row_title, (completed || skipped) ? theme.textMuted : theme.textPrimary);

            String meta = buildRowMeta(type, value, target, streak, skipped);
            row.setTextViewText(R.id.row_meta, meta);
            row.setTextColor(R.id.row_meta, theme.textMuted);

            boolean showPlus = isCountLike && !completed && !skipped;
            row.setImageViewBitmap(
                R.id.row_action_btn,
                renderActionButtonBitmap(ctx, theme, showPlus, completed, iconPx)
            );

            int rowReq = requestBase + (appWidgetId * 16) + i;
            if (!id.isEmpty()) {
                row.setOnClickPendingIntent(
                    R.id.row_root,
                    deepLinkIntent(ctx, "habitat://habit/" + Uri.encode(id), rowReq)
                );
                PendingIntent actionPi = actionIntent(
                    ctx,
                    showPlus
                        ? HabitatWidgetActionReceiver.ACTION_INCREMENT_HABIT
                        : HabitatWidgetActionReceiver.ACTION_TOGGLE_HABIT,
                    id,
                    appWidgetId,
                    rowReq + 500
                );
                row.setOnClickPendingIntent(R.id.row_check, actionPi);
                row.setOnClickPendingIntent(R.id.row_action_btn, actionPi);
            }
            views.addView(R.id.widget_rows, row);
        }
    }

    private static String buildRowMeta(String type, int value, int target, int streak, boolean skipped) {
        if (skipped) return "SKIP";
        if ("count".equals(type) || "timer".equals(type)) {
            return value + "/" + target;
        }
        if (streak > 0) {
            return streak + "d";
        }
        return "";
    }

    private static Bitmap renderSmallBitmap(
        Context ctx,
        JSONObject snapshot,
        HabitatWidgetTheme theme,
        WidgetState state,
        int w,
        int h
    ) {
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        drawRetroFrame(canvas, w, h, theme, 2f);

        Typeface pixel = pixelFont(ctx);
        Typeface mono = monoFont(ctx);

        Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        textPaint.setTypeface(pixel);
        textPaint.setColor(theme.textPrimary);
        textPaint.setTextAlign(Paint.Align.CENTER);

        Paint monoPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        monoPaint.setTypeface(mono);
        monoPaint.setColor(theme.textMuted);
        monoPaint.setTextAlign(Paint.Align.CENTER);

        float pad = Math.min(w, h) * 0.08f;

        // Top dynamic phase label (time of day / all clear)
        String phaseLabel = (state == WidgetState.READY && snapshot != null && snapshot.optInt("totalCount", 0) > 0 && snapshot.optInt("completedCount", 0) >= snapshot.optInt("totalCount", 0))
            ? "ALL CLEAR"
            : timePhaseLabel();
        monoPaint.setTextSize(clampF(h * 0.080f, 11f, 22f));
        monoPaint.setColor(theme.textMuted);
        monoPaint.setTextAlign(Paint.Align.LEFT);
        canvas.drawText(phaseLabel, pad + 4f, pad + monoPaint.getTextSize(), monoPaint);

        // Status pixel dot on top right
        Paint dotPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        dotPaint.setStyle(Paint.Style.FILL);
        dotPaint.setColor(
            state == WidgetState.ERROR ? theme.danger
                : state == WidgetState.READY ? theme.done
                : theme.track
        );
        float dotSize = clampF(h * 0.048f, 6f, 12f);
        canvas.drawRect(w - pad - dotSize - 2f, pad + 3f, w - pad - 2f, pad + 3f + dotSize, dotPaint);

        if (state != WidgetState.READY || snapshot == null) {
            textPaint.setTextSize(clampF(h * 0.12f, 16f, 34f));
            textPaint.setColor(state == WidgetState.ERROR ? theme.danger : theme.textPrimary);
            canvas.drawText(shortStateTitle(state), w / 2f, h * 0.50f, textPaint);

            monoPaint.setTextAlign(Paint.Align.CENTER);
            monoPaint.setTextSize(clampF(h * 0.075f, 10f, 22f));
            canvas.drawText(shortStateHint(state), w / 2f, h * 0.66f, monoPaint);
            return bmp;
        }

        int completed = Math.max(0, snapshot.optInt("completedCount", 0));
        int total = Math.max(0, snapshot.optInt("totalCount", 0));
        int streak = Math.max(0, snapshot.optInt("bestStreak", snapshot.optInt("currentStreak", 0)));
        float ratio = total > 0 ? Math.min(1f, (float) completed / (float) total) : 0f;
        int pct = Math.round(ratio * 100f);
        boolean allDone = total > 0 && completed >= total;

        // Centered segmented radial tick ring (24 crisp segments)
        int segCount = 24;
        int litSegs = Math.round(ratio * segCount);
        float ringSize = Math.min(w, h) * 0.52f;
        float stroke = clampF(ringSize * 0.135f, 8f, 20f);
        float cx = w / 2f;
        float cy = h * 0.49f;
        RectF oval = new RectF(
            cx - ringSize / 2f + stroke / 2f,
            cy - ringSize / 2f + stroke / 2f,
            cx + ringSize / 2f - stroke / 2f,
            cy + ringSize / 2f - stroke / 2f
        );

        Paint segPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        segPaint.setStyle(Paint.Style.STROKE);
        segPaint.setStrokeWidth(stroke);
        segPaint.setStrokeCap(Paint.Cap.BUTT);
        float stepDeg = 360f / segCount;
        float sweepDeg = stepDeg * 0.64f;
        for (int i = 0; i < segCount; i++) {
            segPaint.setColor(i < litSegs ? (allDone ? theme.done : theme.accent) : theme.track);
            canvas.drawArc(oval, -90f + i * stepDeg, sweepDeg, false, segPaint);
        }

        // Subtle inner hairline ring
        Paint innerRing = new Paint(Paint.ANTI_ALIAS_FLAG);
        innerRing.setStyle(Paint.Style.STROKE);
        innerRing.setStrokeWidth(1.5f);
        innerRing.setColor(allDone ? theme.done : theme.border);
        innerRing.setAlpha(allDone ? 180 : 90);
        canvas.drawCircle(cx, cy, ringSize * 0.34f, innerRing);

        // Hero ratio inside ring + micro % label below
        textPaint.setTextSize(clampF(ringSize * 0.28f, 16f, 40f));
        textPaint.setColor(allDone ? theme.done : theme.textPrimary);
        Paint.FontMetrics fm = textPaint.getFontMetrics();
        float heroY = cy - (fm.ascent + fm.descent) / 2f - ringSize * 0.05f;
        canvas.drawText(completed + "/" + total, cx, heroY, textPaint);

        monoPaint.setTextAlign(Paint.Align.CENTER);
        monoPaint.setTextSize(clampF(ringSize * 0.13f, 9f, 18f));
        monoPaint.setColor(allDone ? theme.done : theme.textMuted);
        canvas.drawText(pct + "%", cx, heroY + ringSize * 0.16f, monoPaint);

        // Bottom strip: next incomplete habit on left, streak pill on right
        float bottomY = h - pad - 4f;
        String nextLabel = allDone ? "DONE TODAY" : firstPendingHabitName(snapshot);
        monoPaint.setTextSize(clampF(h * 0.078f, 10f, 22f));
        monoPaint.setColor(allDone ? theme.done : theme.textMuted);
        monoPaint.setTextAlign(Paint.Align.LEFT);
        String streakText = streak + "d";
        float streakW = monoPaint.measureText(streakText) + 18f;
        String trimmedNext = ellipsize(nextLabel, monoPaint, w - pad * 2f - streakW - 10f);
        canvas.drawText(trimmedNext, pad + 4f, bottomY, monoPaint);

        monoPaint.setTextAlign(Paint.Align.RIGHT);
        monoPaint.setColor(streak > 0 ? theme.accent : theme.textMuted);
        canvas.drawText(streakText, w - pad - 4f, bottomY, monoPaint);

        float dSize = clampF(h * 0.032f, 5f, 9f);
        drawPixelDiamond(
            canvas,
            w - pad - 4f - monoPaint.measureText(streakText) - dSize * 1.5f,
            bottomY - monoPaint.getTextSize() * 0.34f,
            dSize,
            streak > 0 ? theme.accent : theme.track
        );

        return bmp;
    }

    private static Bitmap renderHeaderBitmap(
        Context ctx,
        JSONObject snapshot,
        HabitatWidgetTheme theme,
        WidgetState state,
        int w,
        int h,
        String title
    ) {
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        canvas.drawColor(theme.surfaceAlt);

        Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setColor(theme.border);
        line.setStrokeWidth(2f);
        canvas.drawLine(0, h - 1f, w, h - 1f, line);

        Typeface pixel = pixelFont(ctx);
        Typeface mono = monoFont(ctx);

        float padX = clampF(w * 0.035f, 12f, 24f);
        Paint titlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        titlePaint.setTypeface(pixel);
        titlePaint.setColor(theme.textPrimary);
        titlePaint.setTextSize(clampF(h * 0.38f, 15f, 28f));
        titlePaint.setTextAlign(Paint.Align.LEFT);

        Paint rightPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        rightPaint.setTypeface(mono);
        rightPaint.setColor(theme.textMuted);
        rightPaint.setTextSize(clampF(h * 0.28f, 12f, 22f));
        rightPaint.setTextAlign(Paint.Align.RIGHT);

        float textY = h * 0.56f;
        canvas.drawText(title, padX, textY, titlePaint);

        if (state == WidgetState.READY && snapshot != null) {
            int completed = Math.max(0, snapshot.optInt("completedCount", 0));
            int total = Math.max(0, snapshot.optInt("totalCount", 0));
            int streak = Math.max(0, snapshot.optInt("bestStreak", snapshot.optInt("currentStreak", 0)));
            int pct = total > 0 ? Math.round((Math.min(1f, (float) completed / total)) * 100f) : 0;
            String badge = (completed >= total && total > 0 ? "ALL CLEAR · " : "") + pct + "% · " + completed + "/" + total + (streak > 0 ? "  " + streak + "d" : "");
            rightPaint.setColor(completed >= total && total > 0 ? theme.done : theme.textPrimary);
            canvas.drawText(badge, w - padX, textY, rightPaint);

            // Segmented discrete block progress strip at bottom of header
            float barH = clampF(h * 0.11f, 5f, 8f);
            float barY = h - barH - 2f;
            int blocks = Math.max(1, Math.min(12, total > 0 ? total : 6));
            int litBlocks = total > 0 ? Math.round(((float) completed / total) * blocks) : 0;
            float gap = 3f;
            float segW = (w - padX * 2f - gap * (blocks - 1)) / blocks;
            Paint barPaint = new Paint();
            boolean allDone = total > 0 && completed >= total;
            for (int b = 0; b < blocks; b++) {
                barPaint.setColor(b < litBlocks ? (allDone ? theme.done : theme.accent) : theme.track);
                float bx = padX + b * (segW + gap);
                canvas.drawRect(bx, barY, bx + segW, barY + barH, barPaint);
            }
        } else {
            rightPaint.setColor(state == WidgetState.ERROR ? theme.danger : theme.textMuted);
            canvas.drawText(shortStateTitle(state), w - padX, textY, rightPaint);
        }

        return bmp;
    }

    private static Bitmap renderHeatmapBitmap(
        Context ctx,
        JSONObject snapshot,
        HabitatWidgetTheme theme,
        WidgetState state,
        int w,
        int h
    ) {
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        canvas.drawColor(theme.surfaceAlt);

        Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setColor(theme.border);
        line.setStrokeWidth(2f);
        canvas.drawLine(0, 1f, w, 1f, line);

        Typeface mono = monoFont(ctx);
        float padX = clampF(w * 0.035f, 12f, 24f);
        float topY = clampF(h * 0.25f, 18f, 28f);

        Paint labelPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        labelPaint.setTypeface(mono);
        labelPaint.setColor(theme.textMuted);
        labelPaint.setTextSize(clampF(h * 0.14f, 10f, 18f));
        labelPaint.setTextAlign(Paint.Align.LEFT);
        canvas.drawText("7-DAY HEATMAP", padX, topY, labelPaint);

        if (state == WidgetState.READY && snapshot != null) {
            JSONArray hm = snapshot.optJSONArray("heatmap");
            float sum = 0f;
            int cnt = 0;
            if (hm != null) {
                for (int k = 0; k < hm.length(); k++) {
                    JSONObject cell = hm.optJSONObject(k);
                    if (cell != null) {
                        sum += (float) Math.max(0.0, Math.min(1.0, cell.optDouble("ratio", 0.0)));
                        cnt++;
                    }
                }
            }
            int avgPct = cnt > 0 ? Math.round((sum / cnt) * 100f) : 0;
            labelPaint.setTextAlign(Paint.Align.RIGHT);
            canvas.drawText(avgPct + "% AVG  >", w - padX, topY, labelPaint);
        }

        JSONArray heatmap = snapshot != null ? snapshot.optJSONArray("heatmap") : null;
        int cols = 7;
        float gap = clampF(w * 0.02f, 5f, 12f);
        float availW = w - (padX * 2f) - (gap * (cols - 1));
        float cellW = availW / cols;
        float cellTop = topY + clampF(h * 0.10f, 6f, 12f);
        float dayLabelH = clampF(h * 0.20f, 14f, 24f);
        float cellH = Math.max(12f, h - cellTop - dayLabelH - 6f);

        String[] fallbackDays = new String[] { "M", "T", "W", "T", "F", "S", "S" };
        Paint fillPaint = new Paint();
        Paint borderPaint = new Paint();
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(2f);

        Paint dayPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        dayPaint.setTypeface(mono);
        dayPaint.setTextSize(clampF(h * 0.14f, 10f, 16f));
        dayPaint.setTextAlign(Paint.Align.CENTER);

        int rampLen = theme.heatmapRamp.length;
        for (int i = 0; i < cols; i++) {
            float left = padX + i * (cellW + gap);
            float ratio = 0f;
            String dayLabel = fallbackDays[i];
            boolean isToday = (i == cols - 1);

            if (heatmap != null && i < heatmap.length()) {
                JSONObject cell = heatmap.optJSONObject(i);
                if (cell != null) {
                    ratio = (float) Math.max(0.0, Math.min(1.0, cell.optDouble("ratio", 0.0)));
                    String lbl = cell.optString("label", "");
                    if (!lbl.isEmpty()) {
                        dayLabel = lbl.substring(0, 1).toUpperCase(Locale.US);
                    }
                }
            }

            int level = 0;
            if (ratio >= 0.99f) level = 4;
            else if (ratio >= 0.66f) level = 3;
            else if (ratio >= 0.33f) level = 2;
            else if (ratio > 0.01f) level = 1;
            if (level >= rampLen) level = rampLen - 1;

            fillPaint.setColor(theme.heatmapRamp[level]);
            canvas.drawRect(left, cellTop, left + cellW, cellTop + cellH, fillPaint);

            borderPaint.setColor(isToday ? theme.textPrimary : theme.border);
            borderPaint.setStrokeWidth(isToday ? 3f : 1.5f);
            canvas.drawRect(left, cellTop, left + cellW, cellTop + cellH, borderPaint);

            dayPaint.setColor(isToday ? theme.textPrimary : theme.textMuted);
            canvas.drawText(dayLabel, left + cellW / 2f, cellTop + cellH + dayLabelH - 2f, dayPaint);
        }

        return bmp;
    }

    private static Bitmap renderSingleBitmap(
        Context ctx,
        JSONObject snapshot,
        JSONObject habit,
        String habitId,
        HabitatWidgetTheme theme,
        WidgetState state,
        int w,
        int h
    ) {
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        drawRetroFrame(canvas, w, h, theme, 2f);

        Typeface pixel = pixelFont(ctx);
        Typeface mono = monoFont(ctx);

        Paint titlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        titlePaint.setTypeface(pixel);
        titlePaint.setColor(theme.textPrimary);

        Paint monoPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        monoPaint.setTypeface(mono);
        monoPaint.setColor(theme.textMuted);

        float pad = Math.min(w, h) * 0.09f;

        if (state != WidgetState.READY || snapshot == null || habit == null || habitId == null) {
            titlePaint.setTextAlign(Paint.Align.CENTER);
            titlePaint.setTextSize(clampF(h * 0.11f, 14f, 30f));
            String headline = (state == WidgetState.READY && (habit == null || habitId == null))
                ? "NO HABIT"
                : shortStateTitle(state);
            String sub = (state == WidgetState.READY && (habit == null || habitId == null))
                ? "RE-ADD WIDGET"
                : shortStateHint(state);
            canvas.drawText(headline, w / 2f, h * 0.48f, titlePaint);
            monoPaint.setTextAlign(Paint.Align.CENTER);
            monoPaint.setTextSize(clampF(h * 0.075f, 10f, 20f));
            canvas.drawText(sub, w / 2f, h * 0.64f, monoPaint);
            return bmp;
        }

        String name = habit.optString("name", "HABIT");
        String type = habit.optString("type", "boolean");
        boolean completed = habit.optBoolean("completed", false);
        int value = Math.max(0, habit.optInt("value", completed ? 1 : 0));
        int target = Math.max(1, habit.optInt("target", 1));
        int streak = Math.max(0, habit.optInt("streak", 0));
        boolean isCountLike = "count".equals(type) || "timer".equals(type);

        // Top habit title (truncated neatly)
        titlePaint.setTextAlign(Paint.Align.LEFT);
        titlePaint.setTextSize(clampF(h * 0.11f, 13f, 28f));
        String displayName = ellipsize(name, titlePaint, w - pad * 2f);
        canvas.drawText(displayName, pad, pad + titlePaint.getTextSize(), titlePaint);

        // Miniature Dieter Rams hardware switch module
        float plateTop = h * 0.25f;
        float plateBot = h * 0.80f;
        float plateLeft = pad;
        float plateRight = w - pad;
        float plateR = 6f;

        Paint plateFill = new Paint(Paint.ANTI_ALIAS_FLAG);
        plateFill.setColor(theme.surfaceAlt);
        RectF plateRect = new RectF(plateLeft, plateTop, plateRight, plateBot);
        canvas.drawRoundRect(plateRect, plateR, plateR, plateFill);

        Paint plateStroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        plateStroke.setStyle(Paint.Style.STROKE);
        plateStroke.setStrokeWidth(2f);
        plateStroke.setColor(completed ? theme.done : theme.border);
        canvas.drawRoundRect(plateRect, plateR, plateR, plateStroke);

        float innerPad = clampF(w * 0.055f, 8f, 16f);
        // Dark recessed readout bar
        float screenTop = plateTop + innerPad;
        float screenBot = screenTop + (plateBot - plateTop) * 0.30f;
        RectF screenRect = new RectF(plateLeft + innerPad, screenTop, plateRight - innerPad, screenBot);
        Paint screenFill = new Paint(Paint.ANTI_ALIAS_FLAG);
        screenFill.setColor(0xFF141812);
        canvas.drawRoundRect(screenRect, 4f, 4f, screenFill);

        Paint screenText = new Paint(Paint.ANTI_ALIAS_FLAG);
        screenText.setTypeface(pixel);
        screenText.setTextAlign(Paint.Align.CENTER);
        screenText.setColor(completed ? theme.done : (theme.isDark ? theme.textPrimary : 0xFFE4E6E1));
        screenText.setTextSize(clampF((screenBot - screenTop) * 0.62f, 11f, 22f));
        String readout = isCountLike ? (value + "/" + target) : (completed ? "ON" : "OFF");
        Paint.FontMetrics sfm = screenText.getFontMetrics();
        canvas.drawText(
            readout,
            screenRect.centerX(),
            screenRect.centerY() - (sfm.ascent + sfm.descent) / 2f,
            screenText
        );
        if (completed) {
            Paint led = new Paint(Paint.ANTI_ALIAS_FLAG);
            led.setColor(theme.done);
            canvas.drawCircle(screenRect.right - 10f, screenRect.centerY(), 4f, led);
        }

        // Tactile actuator bay below readout
        float bayTop = screenBot + innerPad * 0.7f;
        float bayBot = plateBot - innerPad;
        if (isCountLike) {
            // Vertical groove + horizontal slider thumb
            float ratio = Math.min(1f, (float) value / (float) target);
            float trackW = clampF(w * 0.025f, 4f, 8f);
            float cx = plateRect.centerX();
            Paint trackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            trackPaint.setColor(theme.track);
            RectF trackRect = new RectF(cx - trackW / 2f, bayTop + 2f, cx + trackW / 2f, bayBot - 2f);
            canvas.drawRoundRect(trackRect, trackW / 2f, trackW / 2f, trackPaint);

            float thumbH = clampF((bayBot - bayTop) * 0.24f, 8f, 14f);
            float thumbW = (plateRight - plateLeft) * 0.42f;
            float thumbY = (bayBot - 2f - thumbH) - ratio * Math.max(0f, (bayBot - bayTop - 4f - thumbH));
            Paint thumbFill = new Paint(Paint.ANTI_ALIAS_FLAG);
            thumbFill.setColor(completed ? theme.done : theme.accent);
            canvas.drawRoundRect(
                new RectF(cx - thumbW / 2f, thumbY, cx + thumbW / 2f, thumbY + thumbH),
                3f,
                3f,
                thumbFill
            );
        } else {
            // Flat matte rocker paddle with bottom indicator bar
            RectF paddleRect = new RectF(plateLeft + innerPad, bayTop, plateRight - innerPad, bayBot);
            Paint paddleFill = new Paint(Paint.ANTI_ALIAS_FLAG);
            paddleFill.setColor(theme.surface);
            canvas.drawRoundRect(paddleRect, 4f, 4f, paddleFill);
            canvas.drawRoundRect(paddleRect, 4f, 4f, plateStroke);

            float barW = paddleRect.width() * 0.44f;
            float barH = 4f;
            float barY = completed ? (paddleRect.bottom - 10f) : (paddleRect.bottom - 12f);
            Paint indPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            indPaint.setColor(completed ? theme.done : theme.track);
            canvas.drawRoundRect(
                new RectF(paddleRect.centerX() - barW / 2f, barY, paddleRect.centerX() + barW / 2f, barY + barH),
                2f,
                2f,
                indPaint
            );
        }

        // Bottom streak badge
        monoPaint.setTextAlign(Paint.Align.LEFT);
        monoPaint.setTextSize(clampF(h * 0.080f, 10f, 20f));
        monoPaint.setColor(streak > 0 ? theme.accent : theme.textMuted);
        canvas.drawText(streak + "d STREAK", pad, h - pad * 0.55f, monoPaint);

        monoPaint.setTextAlign(Paint.Align.RIGHT);
        monoPaint.setColor(theme.textMuted);
        canvas.drawText(isCountLike && !completed ? "TAP +1" : (completed ? "TAP UNDO" : "TAP ON"), w - pad, h - pad * 0.55f, monoPaint);

        return bmp;
    }

    private static Bitmap renderCheckboxBitmap(
        HabitatWidgetTheme theme,
        boolean completed,
        boolean skipped,
        int size
    ) {
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float m = Math.max(2f, size * 0.10f);
        RectF box = new RectF(m, m, size - m, size - m);

        Paint fill = new Paint();
        fill.setColor(completed ? theme.done : (skipped ? theme.track : theme.surfaceAlt));
        canvas.drawRect(box, fill);

        Paint border = new Paint();
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(Math.max(2f, size * 0.08f));
        border.setColor(completed ? theme.done : theme.border);
        canvas.drawRect(box, border);

        if (completed) {
            Paint check = new Paint(Paint.ANTI_ALIAS_FLAG);
            check.setColor(theme.isDark ? theme.surface : (theme.isMonochromeLcd ? theme.surface : 0xFFFFFFFF));
            check.setStyle(Paint.Style.STROKE);
            check.setStrokeWidth(Math.max(2.5f, size * 0.13f));
            check.setStrokeCap(Paint.Cap.SQUARE);
            Path path = new Path();
            path.moveTo(size * 0.27f, size * 0.52f);
            path.lineTo(size * 0.44f, size * 0.70f);
            path.lineTo(size * 0.75f, size * 0.34f);
            canvas.drawPath(path, check);
        } else if (skipped) {
            Paint dash = new Paint();
            dash.setColor(theme.textMuted);
            dash.setStrokeWidth(Math.max(2f, size * 0.10f));
            canvas.drawLine(size * 0.30f, size * 0.50f, size * 0.70f, size * 0.50f, dash);
        }
        return bmp;
    }

    private static Bitmap renderActionButtonBitmap(
        Context ctx,
        HabitatWidgetTheme theme,
        boolean showPlus,
        boolean completed,
        int size
    ) {
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float m = 1.5f;
        RectF box = new RectF(m, m, size - m, size - m);

        Paint fill = new Paint();
        fill.setColor(completed ? theme.surfaceAlt : theme.btnBg);
        canvas.drawRect(box, fill);

        Paint border = new Paint();
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(Math.max(1.5f, size * 0.06f));
        border.setColor(theme.border);
        canvas.drawRect(box, border);

        Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
        text.setTypeface(pixelFont(ctx));
        text.setColor(completed ? theme.textMuted : theme.btnText);
        text.setTextAlign(Paint.Align.CENTER);
        text.setTextSize(size * 0.62f);
        String glyph = showPlus ? "+" : (completed ? "-" : ">");
        Paint.FontMetrics fm = text.getFontMetrics();
        canvas.drawText(glyph, size / 2f, size / 2f - (fm.ascent + fm.descent) / 2f, text);
        return bmp;
    }

    private static void drawRetroFrame(Canvas canvas, int w, int h, HabitatWidgetTheme theme, float borderW) {
        canvas.drawColor(theme.surface);
        if (!theme.isMonochromeLcd) {
            Paint hi = new Paint();
            hi.setColor(theme.bevelHi);
            hi.setStrokeWidth(borderW);
            canvas.drawLine(borderW, borderW, w - borderW, borderW, hi);
            canvas.drawLine(borderW, borderW, borderW, h - borderW, hi);

            Paint lo = new Paint();
            lo.setColor(theme.bevelLo);
            lo.setStrokeWidth(borderW);
            canvas.drawLine(borderW, h - borderW, w - borderW, h - borderW, lo);
            canvas.drawLine(w - borderW, borderW, w - borderW, h - borderW, lo);
        }
        Paint border = new Paint();
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(borderW);
        border.setColor(theme.border);
        canvas.drawRect(borderW / 2f, borderW / 2f, w - borderW / 2f, h - borderW / 2f, border);
    }

    private static void drawPixelDiamond(Canvas canvas, float cx, float cy, float r, int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
        Path path = new Path();
        path.moveTo(cx, cy - r);
        path.lineTo(cx + r, cy);
        path.lineTo(cx, cy + r);
        path.lineTo(cx - r, cy);
        path.close();
        canvas.drawPath(path, p);
    }

    private static HabitatWidgetTheme themeFrom(JSONObject snapshot) {
        String themeName = snapshot != null ? snapshot.optString("theme", "teal") : "teal";
        return HabitatWidgetTheme.forTheme(themeName);
    }

    private static WidgetState resolveState(JSONObject snapshot) {
        if (snapshot == null) return WidgetState.LOADING;
        if (!snapshot.optBoolean("signedIn", true)) return WidgetState.SIGNED_OUT;
        if (snapshot.optBoolean("loading", false)) return WidgetState.LOADING;
        String err = snapshot.optString("error", "");
        if (err != null && !err.trim().isEmpty() && !"null".equals(err)) {
            return WidgetState.ERROR;
        }
        JSONArray habits = snapshot.optJSONArray("habits");
        if (habits == null || habits.length() == 0) {
            return WidgetState.EMPTY;
        }
        return WidgetState.READY;
    }

    private static String shortStateTitle(WidgetState state) {
        switch (state) {
            case SIGNED_OUT:
                return "SIGN IN";
            case ERROR:
                return "SYNC ERR";
            case EMPTY:
                return "NO HABITS";
            case LOADING:
            default:
                return "SYNCING...";
        }
    }

    private static String shortStateHint(WidgetState state) {
        switch (state) {
            case SIGNED_OUT:
                return "TAP TO OPEN";
            case ERROR:
                return "TAP TO RETRY";
            case EMPTY:
                return "TAP TO ADD";
            case LOADING:
            default:
                return "OPEN APP";
        }
    }

    private static String stateMessage(WidgetState state, JSONObject snapshot) {
        switch (state) {
            case SIGNED_OUT:
                return "SIGN IN TO SYNC HABITS";
            case ERROR: {
                String err = snapshot != null ? snapshot.optString("error", "") : "";
                return err.isEmpty() ? "SYNC ERROR — TAP TO RETRY" : ("ERR: " + err);
            }
            case EMPTY:
                return "NO HABITS DUE TODAY";
            case LOADING:
            default:
                return "SYNCING HABITAT.EXE...";
        }
    }

    private static JSONObject findHabit(JSONObject snapshot, String habitId) {
        if (snapshot == null || habitId == null || habitId.isEmpty()) return null;
        JSONArray habits = snapshot.optJSONArray("habits");
        if (habits == null) return null;
        for (int i = 0; i < habits.length(); i++) {
            JSONObject h = habits.optJSONObject(i);
            if (h != null && habitId.equals(h.optString("id", ""))) {
                return h;
            }
        }
        return null;
    }

    private static PendingIntent deepLinkIntent(Context ctx, String uriString, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uriString));
        intent.setPackage(ctx.getPackageName());
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(ctx, requestCode, intent, flags);
    }

    private static PendingIntent actionIntent(
        Context ctx,
        String action,
        String habitId,
        int appWidgetId,
        int requestCode
    ) {
        Intent intent = new Intent(ctx, HabitatWidgetActionReceiver.class);
        intent.setAction(action);
        intent.putExtra(HabitatWidgetActionReceiver.EXTRA_HABIT_ID, habitId);
        intent.putExtra(HabitatWidgetActionReceiver.EXTRA_WIDGET_ID, appWidgetId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(ctx, requestCode, intent, flags);
    }

    private static Typeface pixelFont(Context ctx) {
        if (cachedPixelFont != null) return cachedPixelFont;
        try {
            Typeface tf = ResourcesCompat.getFont(ctx, R.font.pixelify_sans);
            if (tf != null) {
                cachedPixelFont = tf;
                return tf;
            }
        } catch (Throwable ignored) {}
        return Typeface.DEFAULT_BOLD;
    }

    private static Typeface monoFont(Context ctx) {
        return pixelFont(ctx);
    }

    private static String timePhaseLabel() {
        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (hour >= 5 && hour < 12) return "MORNING";
        if (hour >= 12 && hour < 17) return "DAYTIME";
        if (hour >= 17 && hour < 21) return "EVENING";
        return "NIGHT";
    }

    private static String firstPendingHabitName(JSONObject snapshot) {
        if (snapshot == null) return "TODAY";
        JSONArray habits = snapshot.optJSONArray("habits");
        if (habits == null) return "TODAY";
        for (int i = 0; i < habits.length(); i++) {
            JSONObject h = habits.optJSONObject(i);
            if (h != null && !h.optBoolean("completed", false) && !h.optBoolean("skipped", false)) {
                return h.optString("name", "NEXT");
            }
        }
        return "ALL CLEAR";
    }

    private static int clampPx(Context ctx, int dp, int minDp, int maxDp) {
        DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
        float clampedDp = Math.max(minDp, Math.min(maxDp, dp));
        int px = Math.round(clampedDp * dm.density);
        return Math.max(32, Math.min(MAX_BITMAP_PX, px));
    }

    private static float clampF(float value, float min, float max) {
        return Math.max(min, Math.min(max, value));
    }

    private static String ellipsize(String text, Paint paint, float maxWidth) {
        if (text == null) return "";
        if (paint.measureText(text) <= maxWidth) return text;
        String suffix = "...";
        float avail = maxWidth - paint.measureText(suffix);
        if (avail <= 0f) return suffix;
        int end = text.length();
        while (end > 0 && paint.measureText(text, 0, end) > avail) {
            end--;
        }
        return text.substring(0, end) + suffix;
    }
}
