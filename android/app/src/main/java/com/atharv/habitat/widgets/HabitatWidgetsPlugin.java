package com.atharv.habitat.widgets;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor 7 bridge connecting HABITAT.EXE's TypeScript store to native Android
 * home-screen widgets via HabitatWidgetStore and HabitatWidgetRenderer.
 */
@CapacitorPlugin(name = "HabitatWidgets")
public class HabitatWidgetsPlugin extends Plugin {
    @PluginMethod
    public void syncSnapshot(PluginCall call) {
        String snapshotJson = call.getString("snapshotJson", "");
        Context ctx = getContext();
        HabitatWidgetStore.saveSnapshot(ctx, snapshotJson);
        HabitatWidgetRenderer.refreshAll(ctx);
        call.resolve();
    }

    @PluginMethod
    public void drainPendingActions(PluginCall call) {
        String actionsJson = HabitatWidgetStore.drainPendingActionsJson(getContext());
        JSObject ret = new JSObject();
        ret.put("actionsJson", actionsJson);
        call.resolve(ret);
    }

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        HabitatWidgetRenderer.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getPinnedCount(PluginCall call) {
        Context ctx = getContext();
        int total = 0;
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            if (mgr != null) {
                total += countIds(mgr, ctx, SmallProgressWidgetProvider.class);
                total += countIds(mgr, ctx, MediumHabitsWidgetProvider.class);
                total += countIds(mgr, ctx, LargeHeatmapWidgetProvider.class);
                total += countIds(mgr, ctx, SingleHabitWidgetProvider.class);
            }
        } catch (Throwable ignored) {}

        JSObject ret = new JSObject();
        ret.put("count", total);
        call.resolve(ret);
    }

    private static int countIds(AppWidgetManager mgr, Context ctx, Class<?> provider) {
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, provider));
        return ids == null ? 0 : ids.length;
    }
}
