package com.atharv.habitat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Receives quick Done / +1 action intents from Android 16 Origin Island Live Update
 * notifications and forwards them to OriginIslandPlugin (or queues them when paused).
 */
public class OriginIslandActionReceiver extends BroadcastReceiver {
    public static final String ACTION_DONE = "com.atharv.habitat.ISLAND_ACTION_DONE";
    public static final String ACTION_STEP = "com.atharv.habitat.ISLAND_ACTION_STEP";
    public static final String EXTRA_HABIT_ID = "habitId";
    public static final String EXTRA_NEXT_VALUE = "nextValue";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String habitId = intent.getStringExtra(EXTRA_HABIT_ID);
        if (habitId == null || habitId.isEmpty()) return;

        if (ACTION_DONE.equals(intent.getAction())) {
            OriginIslandPlugin.dispatchNativeAction(context, "done", habitId, -1);
        } else if (ACTION_STEP.equals(intent.getAction())) {
            int nextVal = intent.getIntExtra(EXTRA_NEXT_VALUE, 1);
            OriginIslandPlugin.dispatchNativeAction(context, "step", habitId, nextVal);
        }
    }
}
