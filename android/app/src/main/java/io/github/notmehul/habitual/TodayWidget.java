package io.github.notmehul.habitual;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Set;

/**
 * Today on the home screen: the XP goal, the streak, and up to three tasks
 * due. Tapping a task's circle ticks it off (WidgetTicks); tapping its name
 * opens it in the app.
 */
public class TodayWidget extends AppWidgetProvider {

    /** Each task row: the row, its name and its circle. */
    private static final int[][] ROWS = {
        { R.id.widget_row1, R.id.widget_row1_title, R.id.widget_row1_check },
        { R.id.widget_row2, R.id.widget_row2_title, R.id.widget_row2_check },
        { R.id.widget_row3, R.id.widget_row3_title, R.id.widget_row3_check },
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class));
        if (ids.length > 0) manager.updateAppWidget(ids, views(context));
    }

    static RemoteViews views(Context context) {
        SharedPreferences prefs = WidgetViews.prefs(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        views.setTextViewText(R.id.widget_xp, WidgetViews.line(prefs, "xp", "0"));
        views.setTextViewText(R.id.widget_goal, WidgetViews.line(prefs, "goal", context.getString(R.string.widget_open)));
        views.setTextViewText(R.id.widget_streak, WidgetViews.line(prefs, "streak", "0"));
        views.setTextViewText(R.id.widget_status, WidgetViews.line(prefs, "status", ""));
        views.setProgressBar(R.id.widget_goal_bar, 100, WidgetViews.number(prefs, "goalPercent"), false);
        Set<String> ticked = WidgetTicks.ticked(context);
        for (int i = 0; i < ROWS.length; i++) {
            String id = WidgetViews.line(prefs, "row" + (i + 1) + "Id", "");
            int[] row = ROWS[i];
            views.setViewVisibility(row[0], id.isEmpty() ? View.GONE : View.VISIBLE);
            if (id.isEmpty()) continue;
            boolean done = ticked.contains(id);
            views.setTextViewText(row[1], WidgetViews.line(prefs, "row" + (i + 1) + "Title", ""));
            views.setTextColor(row[1], context.getColor(done ? R.color.widget_dim : R.color.widget_heading));
            views.setImageViewResource(row[2], done ? R.drawable.ic_widget_checked : R.drawable.ic_widget_check);
            views.setOnClickPendingIntent(row[2], WidgetTicks.onTap(context, id, 20 + i));
            WidgetViews.openOnTap(context, views, row[1], "task?id=" + android.net.Uri.encode(id), 10 + i);
        }
        String next = WidgetViews.line(prefs, "next", "");
        views.setTextViewText(R.id.widget_next, next);
        views.setViewVisibility(R.id.widget_next, next.isEmpty() ? View.GONE : View.VISIBLE);
        WidgetViews.openOnTap(context, views, R.id.widget_root, "open", 1);
        return views;
    }
}
