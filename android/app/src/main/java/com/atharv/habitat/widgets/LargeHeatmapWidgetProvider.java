package com.atharv.habitat.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;

/**
 * 4x4 Large Heatmap home-screen widget displaying today's header,
 * up to 5 interactive habit rows, and a 7-day consistency heatmap.
 */
public class LargeHeatmapWidgetProvider extends AppWidgetProvider {

    private static final int DEFAULT_WIDTH_DP = 250;
    private static final int DEFAULT_HEIGHT_DP = 250;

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

    private static void updateWidget(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId,
        Bundle options
    ) {
        int[] dims = SmallProgressWidgetProvider.resolveSizeDp(options, DEFAULT_WIDTH_DP, DEFAULT_HEIGHT_DP);
        RemoteViews views = HabitatWidgetRenderer.buildLarge(context, appWidgetId, dims[0], dims[1]);
        if (views != null) {
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
