package com.atharv.habitat.widgets;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;

/**
 * 2x2 Small Progress home-screen widget displaying today's completion ring,
 * fraction, and active streak.
 */
public class SmallProgressWidgetProvider extends AppWidgetProvider {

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

    private static void updateWidget(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId,
        Bundle options
    ) {
        int[] dims = resolveSizeDp(options, DEFAULT_WIDTH_DP, DEFAULT_HEIGHT_DP);
        RemoteViews views = HabitatWidgetRenderer.buildSmall(context, appWidgetId, dims[0], dims[1]);
        if (views != null) {
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }

    static int[] resolveSizeDp(Bundle options, int defaultWidthDp, int defaultHeightDp) {
        if (options == null) {
            return new int[] { defaultWidthDp, defaultHeightDp };
        }
        int minWidth = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int maxWidth = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0);
        int minHeight = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        int widthDp = minWidth > 0 ? minWidth : (maxWidth > 0 ? maxWidth : defaultWidthDp);
        int heightDp = minHeight > 0 ? minHeight : defaultHeightDp;
        return new int[] { widthDp, heightDp };
    }
}
