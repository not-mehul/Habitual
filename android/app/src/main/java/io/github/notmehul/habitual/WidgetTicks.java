package io.github.notmehul.habitual;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Tasks ticked off on the Today widget, kept with the moment of the tick
 * until the app next opens and counts them (src/platform/widget.ts,
 * takeTicks). The app's day-by-day reckoning lives in its own code, so a
 * tick is only recorded here; the app then completes each task at the
 * time it was ticked, so it counts for the right day.
 *
 * The receiver isn't exported: only the widget's own PendingIntents can
 * reach it, so no other app or web page can tick anything off.
 */
public class WidgetTicks extends BroadcastReceiver {

    static final String ACTION = "io.github.notmehul.habitual.TICK";
    static final String EXTRA_TASK = "taskId";
    private static final String PREFS = "habitual_ticks";
    private static final String KEY = "ticks";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!ACTION.equals(intent.getAction())) return;
        String taskId = intent.getStringExtra(EXTRA_TASK);
        if (taskId == null || taskId.isEmpty()) return;
        toggle(context, taskId);
        TodayWidget.refresh(context);
    }

    /** The tap on a task's circle: ticks it, or unticks it if it was ticked. */
    static PendingIntent onTap(Context context, String taskId, int requestCode) {
        Intent intent = new Intent(context, WidgetTicks.class).setAction(ACTION).putExtra(EXTRA_TASK, taskId);
        return PendingIntent.getBroadcast(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray read(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static synchronized void toggle(Context context, String taskId) {
        JSONArray ticks = read(context);
        JSONArray next = new JSONArray();
        boolean removed = false;
        for (int i = 0; i < ticks.length(); i++) {
            JSONObject tick = ticks.optJSONObject(i);
            if (tick == null) continue;
            if (taskId.equals(tick.optString(EXTRA_TASK))) removed = true;
            else next.put(tick);
        }
        if (!removed) {
            try {
                next.put(new JSONObject().put(EXTRA_TASK, taskId).put("at", System.currentTimeMillis()));
            } catch (JSONException ignored) {
                // put() with a string and a long never throws.
            }
        }
        prefs(context).edit().putString(KEY, next.toString()).commit();
    }

    /** The tasks ticked and not yet counted. */
    static synchronized Set<String> ticked(Context context) {
        Set<String> ids = new HashSet<>();
        JSONArray ticks = read(context);
        for (int i = 0; i < ticks.length(); i++) {
            JSONObject tick = ticks.optJSONObject(i);
            if (tick != null) ids.add(tick.optString(EXTRA_TASK));
        }
        return ids;
    }

    /** Hands the ticks to the app and forgets them. */
    static synchronized JSONArray take(Context context) {
        JSONArray ticks = read(context);
        prefs(context).edit().remove(KEY).commit();
        return ticks;
    }
}
