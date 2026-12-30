package com.mizan.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AdhanAlarmPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        handleAdhanIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleAdhanIntent(intent);
    }

    private void handleAdhanIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra("stop_adhan", false)) {
            AdhanPlaybackService.stop(this);
        }
    }
}
