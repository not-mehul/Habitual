package io.github.notmehul.habitual;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.view.View;
import android.widget.RemoteViews;

/** The rank's emblem, the way to the next level, and the badge nearest to being won. */
public class RankWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, RankWidget.class));
        if (ids.length > 0) manager.updateAppWidget(ids, views(context));
    }

    static RemoteViews views(Context context) {
        SharedPreferences prefs = WidgetViews.prefs(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_rank);
        views.setTextViewText(R.id.widget_rank_eyebrow, WidgetViews.line(prefs, "rankEyebrow", ""));
        views.setTextViewText(R.id.widget_rank_title, WidgetViews.line(prefs, "rankTitle", context.getString(R.string.app_name)));
        views.setTextViewText(R.id.widget_level, WidgetViews.line(prefs, "level", context.getString(R.string.widget_open)));
        views.setProgressBar(R.id.widget_level_bar, 100, WidgetViews.number(prefs, "levelPercent"), false);
        Bitmap rank = WidgetViews.image(context, "rank");
        if (rank != null) views.setImageViewBitmap(R.id.widget_rank_art, rank);
        String badge = WidgetViews.line(prefs, "badge", "");
        Bitmap badgeArt = WidgetViews.image(context, "badge");
        views.setTextViewText(R.id.widget_badge, badge);
        views.setViewVisibility(R.id.widget_badge_row, badge.isEmpty() ? View.GONE : View.VISIBLE);
        if (badgeArt != null) views.setImageViewBitmap(R.id.widget_badge_art, badgeArt);
        WidgetViews.openOnTap(context, views, R.id.widget_root, "profile", 2);
        return views;
    }
}
