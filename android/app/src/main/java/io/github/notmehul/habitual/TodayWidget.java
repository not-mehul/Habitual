package io.github.notmehul.habitual;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

/** Today on the home screen: the XP goal, the streak and what is due next. */
public class TodayWidget extends AppWidgetProvider {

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
        String next = WidgetViews.line(prefs, "next", "");
        views.setTextViewText(R.id.widget_next, next);
        views.setViewVisibility(R.id.widget_next, next.isEmpty() ? View.GONE : View.VISIBLE);
        WidgetViews.openOnTap(context, views, R.id.widget_root, "open", 1);
        return views;
    }
}
