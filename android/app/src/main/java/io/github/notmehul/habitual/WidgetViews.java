package io.github.notmehul.habitual;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.widget.RemoteViews;
import java.io.File;

/** What the widgets share: the lines the app last sent, the art, and opening the app. */
final class WidgetViews {

    private WidgetViews() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(HabitualWidgetPlugin.PREFS, Context.MODE_PRIVATE);
    }

    static String line(SharedPreferences prefs, String key, String fallback) {
        String value = prefs.getString(key, null);
        return value == null || value.isEmpty() ? fallback : value;
    }

    static int number(SharedPreferences prefs, String key) {
        try {
            return Math.max(0, Math.min(100, Integer.parseInt(prefs.getString(key, "0"))));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** The art the app painted, or null before it first has. */
    static Bitmap image(Context context, String name) {
        File file = HabitualWidgetPlugin.imageFile(context, name);
        return file.exists() ? BitmapFactory.decodeFile(file.getPath()) : null;
    }

    /** Tapping the widget opens the app, at the section it shows. */
    static void openOnTap(Context context, RemoteViews views, int viewId, String target, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("habitual://" + target), context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(viewId, pending);
    }
}
