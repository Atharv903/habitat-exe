package com.atharv.habitat.widgets;

import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.widget.LinearLayout;
import android.widget.RemoteViews;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.res.ResourcesCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.atharv.habitat.R;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Theme-matched configuration screen for choosing which habit to pin
 * to a 2x2 {@link SingleHabitWidgetProvider} instance.
 */
public class SingleHabitWidgetConfigActivity extends AppCompatActivity {

    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private HabitatWidgetTheme theme;
    private Typeface displayFont;
    private Typeface monoFont;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Ensure pressing Back cancels widget placement cleanly.
        setResult(RESULT_CANCELED);

        Intent intent = getIntent();
        if (intent != null && intent.getExtras() != null) {
            appWidgetId = intent.getExtras().getInt(
                AppWidgetManager.EXTRA_APPWIDGET_ID,
                AppWidgetManager.INVALID_APPWIDGET_ID
            );
        }
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }

        setContentView(R.layout.activity_widget_single_config);

        displayFont = safeFont(R.font.pixelify_sans, Typeface.DEFAULT_BOLD);
        monoFont = safeFont(R.font.ibm_plex_mono, Typeface.MONOSPACE);

        JSONObject snapshot = HabitatWidgetStore.loadSnapshot(this);
        String themeName = snapshot != null ? snapshot.optString("theme", "teal") : "teal";
        theme = HabitatWidgetTheme.forTheme(themeName);

        applySystemBars(theme.surface);
        bindChromeAndInsets();
        renderHabits(snapshot);
    }

    private Typeface safeFont(int resId, Typeface fallback) {
        try {
            Typeface loaded = ResourcesCompat.getFont(this, resId);
            return loaded != null ? loaded : fallback;
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private void applySystemBars(int surfaceColor) {
        Window window = getWindow();
        if (window == null) return;
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(surfaceColor);
        window.setNavigationBarColor(surfaceColor);

        boolean lightSurface = isLightColor(surfaceColor);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(lightSurface);
            controller.setAppearanceLightNavigationBars(lightSurface);
        }
    }

    private static boolean isLightColor(int color) {
        double r = Color.red(color) / 255.0;
        double g = Color.green(color) / 255.0;
        double b = Color.blue(color) / 255.0;
        double luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return luminance > 0.55;
    }

    private void bindChromeAndInsets() {
        View root = findViewById(R.id.config_root);
        root.setBackgroundColor(theme.surface);

        final int basePadH = dp(16);
        final int basePadV = dp(14);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            v.setPadding(
                basePadH + bars.left,
                basePadV + bars.top,
                basePadH + bars.right,
                basePadV + bars.bottom
            );
            return insets;
        });

        TextView badge = findViewById(R.id.config_badge);
        badge.setTypeface(monoFont);
        badge.setTextColor(theme.accent);
        badge.setBackground(makeFrame(theme.accentBg, theme.accent, 1, 2));

        TextView title = findViewById(R.id.config_title);
        title.setTypeface(displayFont);
        title.setTextColor(theme.textPrimary);

        TextView subtitle = findViewById(R.id.config_subtitle);
        subtitle.setTypeface(monoFont);
        subtitle.setTextColor(theme.textMuted);

        View divider = findViewById(R.id.config_divider);
        divider.setBackgroundColor(theme.border);

        TextView cancelBtn = findViewById(R.id.config_cancel_btn);
        cancelBtn.setTypeface(monoFont);
        cancelBtn.setTextColor(theme.textPrimary);
        cancelBtn.setBackground(makeFrame(theme.surfaceAlt, theme.border, 1, 2));
        cancelBtn.setOnClickListener(v -> finish());
    }

    private void renderHabits(JSONObject snapshot) {
        LinearLayout list = findViewById(R.id.config_habit_list);
        LinearLayout emptyCard = findViewById(R.id.config_empty_card);
        TextView emptyTitle = findViewById(R.id.config_empty_title);
        TextView emptyBody = findViewById(R.id.config_empty_body);
        TextView openAppBtn = findViewById(R.id.config_open_app_btn);

        list.removeAllViews();

        boolean signedIn = snapshot != null && snapshot.optBoolean("signedIn", false);
        boolean loading = snapshot != null && snapshot.optBoolean("loading", false);
        String error = (snapshot != null && !snapshot.isNull("error")) ? snapshot.optString("error", null) : null;
        JSONArray habits = snapshot != null ? snapshot.optJSONArray("habits") : null;

        if (snapshot == null || (!signedIn && (habits == null || habits.length() == 0))) {
            showEmptyState(
                emptyCard,
                emptyTitle,
                emptyBody,
                openAppBtn,
                getString(R.string.widget_config_empty_signed_out_title),
                getString(R.string.widget_config_empty_signed_out_body)
            );
            return;
        }

        if (loading && (habits == null || habits.length() == 0)) {
            showEmptyState(
                emptyCard,
                emptyTitle,
                emptyBody,
                openAppBtn,
                getString(R.string.widget_config_loading_title),
                getString(R.string.widget_config_loading_body)
            );
            return;
        }

        if (habits == null || habits.length() == 0) {
            String body = !TextUtils.isEmpty(error)
                ? getString(R.string.widget_config_error_body, error)
                : getString(R.string.widget_config_empty_body);
            showEmptyState(
                emptyCard,
                emptyTitle,
                emptyBody,
                openAppBtn,
                getString(R.string.widget_config_empty_title),
                body
            );
            return;
        }

        emptyCard.setVisibility(View.GONE);
        list.setVisibility(View.VISIBLE);

        for (int i = 0; i < habits.length(); i++) {
            JSONObject habit = habits.optJSONObject(i);
            if (habit == null) continue;
            String id = habit.optString("id", "");
            if (id.isEmpty()) continue;

            View row = buildHabitRow(habit);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            if (i > 0) {
                lp.topMargin = dp(8);
            }
            list.addView(row, lp);
        }

        if (list.getChildCount() == 0) {
            showEmptyState(
                emptyCard,
                emptyTitle,
                emptyBody,
                openAppBtn,
                getString(R.string.widget_config_empty_title),
                getString(R.string.widget_config_empty_body)
            );
        }
    }

    private void showEmptyState(
        LinearLayout emptyCard,
        TextView emptyTitle,
        TextView emptyBody,
        TextView openAppBtn,
        String titleText,
        String bodyText
    ) {
        emptyCard.setVisibility(View.VISIBLE);
        emptyCard.setBackground(makeFrame(theme.surfaceAlt, theme.border, 1, 2));

        emptyTitle.setTypeface(displayFont);
        emptyTitle.setTextColor(theme.textPrimary);
        emptyTitle.setText(titleText);

        emptyBody.setTypeface(monoFont);
        emptyBody.setTextColor(theme.textMuted);
        emptyBody.setText(bodyText);

        openAppBtn.setTypeface(monoFont);
        openAppBtn.setTextColor(theme.btnText);
        openAppBtn.setBackground(makeFrame(theme.btnBg, theme.accent, 1, 2));
        openAppBtn.setOnClickListener(v -> {
            Intent launch = new Intent(Intent.ACTION_VIEW, Uri.parse("habitat://today"));
            launch.setPackage(getPackageName());
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            try {
                startActivity(launch);
            } catch (Exception ignored) {
                // App launch failed silently; user can still return manually.
            }
            finish();
        });
    }

    private View buildHabitRow(JSONObject habit) {
        final String habitId = habit.optString("id", "");
        String name = habit.optString("name", "Untitled");
        String type = habit.optString("type", "boolean");
        boolean completed = habit.optBoolean("completed", false);
        boolean skipped = habit.optBoolean("skipped", false);
        int value = habit.optInt("value", 0);
        int target = Math.max(1, habit.optInt("target", 1));
        int streak = Math.max(0, habit.optInt("streak", 0));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(12), dp(12), dp(12), dp(12));
        row.setBackground(makeFrame(
            completed ? theme.accentBg : theme.surfaceAlt,
            completed ? theme.done : theme.border,
            1,
            2
        ));
        row.setClickable(true);
        row.setFocusable(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            TypedValue outValue = new TypedValue();
            if (getTheme().resolveAttribute(android.R.attr.selectableItemBackground, outValue, true)) {
                row.setForeground(getDrawable(outValue.resourceId));
            }
        }

        // Status glyph box
        TextView indicator = new TextView(this);
        indicator.setTypeface(monoFont);
        indicator.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        indicator.setGravity(Gravity.CENTER);
        indicator.setText(completed ? "OK" : (skipped ? "--" : "[]"));
        indicator.setTextColor(completed ? theme.btnText : theme.textMuted);
        indicator.setBackground(makeFrame(
            completed ? theme.done : theme.track,
            completed ? theme.done : theme.border,
            1,
            2
        ));
        LinearLayout.LayoutParams indLp = new LinearLayout.LayoutParams(dp(34), dp(34));
        indLp.rightMargin = dp(12);
        row.addView(indicator, indLp);

        // Text column
        LinearLayout textCol = new LinearLayout(this);
        textCol.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);

        TextView nameView = new TextView(this);
        nameView.setTypeface(displayFont);
        nameView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        nameView.setTextColor(theme.textPrimary);
        nameView.setSingleLine(true);
        nameView.setEllipsize(TextUtils.TruncateAt.END);
        nameView.setText(name);
        textCol.addView(nameView);

        String typeLabel = formatMeta(type, value, target, streak, skipped);
        TextView metaView = new TextView(this);
        metaView.setTypeface(monoFont);
        metaView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        metaView.setTextColor(theme.textMuted);
        metaView.setSingleLine(true);
        metaView.setEllipsize(TextUtils.TruncateAt.END);
        metaView.setText(typeLabel);
        LinearLayout.LayoutParams metaLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        metaLp.topMargin = dp(2);
        textCol.addView(metaView, metaLp);

        row.addView(textCol, colLp);

        // Pin affordance
        TextView pinTag = new TextView(this);
        pinTag.setTypeface(monoFont);
        pinTag.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        pinTag.setTextColor(theme.accent);
        pinTag.setText("PIN >");
        LinearLayout.LayoutParams pinLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        pinLp.leftMargin = dp(10);
        row.addView(pinTag, pinLp);

        row.setOnClickListener(v -> selectHabitAndFinish(habitId));
        return row;
    }

    private static String formatMeta(String type, int value, int target, int streak, boolean skipped) {
        StringBuilder sb = new StringBuilder();
        if ("count".equals(type)) {
            sb.append(value).append('/').append(target);
        } else if ("timer".equals(type)) {
            sb.append(value).append('/').append(target).append("m");
        } else if ("checklist".equals(type)) {
            sb.append(value).append('/').append(target).append(" items");
        } else {
            sb.append("daily");
        }
        if (skipped) {
            sb.append("  |  skipped");
        } else if (streak > 0) {
            sb.append("  |  ").append(streak).append("d streak");
        }
        return sb.toString().toUpperCase();
    }

    private void selectHabitAndFinish(String habitId) {
        HabitatWidgetStore.setSingleWidgetHabitId(this, appWidgetId, habitId);

        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        Bundle options = manager.getAppWidgetOptions(appWidgetId);
        int[] dims = SmallProgressWidgetProvider.resolveSizeDp(options, 110, 110);
        RemoteViews views = HabitatWidgetRenderer.buildSingle(this, appWidgetId, dims[0], dims[1]);
        if (views != null) {
            manager.updateAppWidget(appWidgetId, views);
        }

        Intent result = new Intent();
        result.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        setResult(RESULT_OK, result);
        finish();
    }

    private GradientDrawable makeFrame(int fillColor, int strokeColor, int strokeDp, int radiusDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setShape(GradientDrawable.RECTANGLE);
        gd.setColor(fillColor);
        gd.setCornerRadius(dp(radiusDp));
        gd.setStroke(dp(strokeDp), strokeColor);
        return gd;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }
}
