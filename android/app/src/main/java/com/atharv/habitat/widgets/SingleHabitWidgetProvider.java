package com.atharv.habitat.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;

/**
 * 2x2 Single Habit home-screen widget pinned to a user-chosen habit
 * via {@link SingleHabitWidgetConfigActivity}.
 */
public class SingleHabitWidgetProvider extends AppWidgetProvider {

    private static final int DEFAULT_WIDTH_DP = 110;
    private static final int DEFAULT_HEIGHT_DP = 110;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId, appWidgetManager.getAppWidgetOptions(appWidgetId));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId,
        Bundle newOptions
    ) {
        updateWidget(context, appWidgetManager, appWidgetId, newOptions);
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int appWidgetId : appWidgetIds) {
            HabitatWidgetStore.clearSingleWidgetHabitId(context, appWidgetId);
        }
    }

    private static void updateWidget(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId,
        Bundle options
    ) {
        int[] dims = SmallProgressWidgetProvider.resolveSizeDp(options, DEFAULT_WIDTH_DP, DEFAULT_HEIGHT_DP);
        RemoteViews views = HabitatWidgetRenderer.buildSingle(context, appWidgetId, dims[0], dims[1]);
        if (views != null) {
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
