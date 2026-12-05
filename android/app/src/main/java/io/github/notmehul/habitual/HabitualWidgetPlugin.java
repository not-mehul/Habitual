package io.github.notmehul.habitual;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Iterator;

/**
 * The bridge from the app to its home-screen widgets (src/platform/widget.ts).
 * The app sends the lines to show and the art, painted as PNG; they are kept
 * here, so the widgets can draw without the app running, and every widget
 * is redrawn. The app also takes the tasks ticked off on the widget.
 */
@CapacitorPlugin(name = "HabitualWidget")
public class HabitualWidgetPlugin extends Plugin {

    static final String PREFS = "habitual_widget";
    /** The art the widgets show, by name: rank.png, badge.png. */
    static final String[] IMAGES = { "rank", "badge" };

    static File imageFile(Context context, String name) {
        File dir = new File(context.getFilesDir(), "widget");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, name + ".png");
    }

    @PluginMethod
    public void update(PluginCall call) {
        Context context = getContext();
        JSObject lines = call.getObject("lines", new JSObject());
        JSObject images = call.getObject("images", new JSObject());
        SharedPreferences.Editor prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        Iterator<String> keys = lines.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            prefs.putString(key, lines.optString(key, ""));
        }
        prefs.apply();
        for (String name : IMAGES) {
            String data = images.optString(name, "");
            if (data.isEmpty()) continue;
            try (FileOutputStream out = new FileOutputStream(imageFile(context, name))) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            } catch (IOException | IllegalArgumentException e) {
                call.reject("The widget art could not be kept", e);
                return;
            }
        }
        TodayWidget.refresh(context);
        RankWidget.refresh(context);
        call.resolve();
    }

    /** The tasks ticked off on the widget since the app last looked, each with the moment (ms) it was ticked. */
    @PluginMethod
    public void takeTicks(PluginCall call) {
        JSObject result = new JSObject();
        result.put("ticks", WidgetTicks.take(getContext()));
        TodayWidget.refresh(getContext());
        call.resolve(result);
    }
}
