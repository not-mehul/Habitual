package io.github.notmehul.habitual;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Backups to the folder the person picks (src/state/backup.svelte.ts).
        registerPlugin(FolderSyncPlugin.class);
        // The home-screen widgets (src/platform/widget.ts).
        registerPlugin(HabitualWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
