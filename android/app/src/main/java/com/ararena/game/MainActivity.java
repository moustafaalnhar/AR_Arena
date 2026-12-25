package com.ararena.game;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private WifiManager.WifiLock wifi;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        WifiManager m = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (m != null) {
            wifi = m.createWifiLock(Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF, "ararenas:match");
            wifi.setReferenceCounted(false);
        }
        if (getBridge() != null) getBridge().getWebView().addJavascriptInterface(new Phone(), "ArenaPhone");
    }

    @Override
    public void onDestroy() {
        hold(false);
        super.onDestroy();
    }

    /** To save power, Wi-Fi dozes between messages, which adds up to a tenth of a second to every one. During a room it stays awake. */
    private synchronized void hold(boolean on) {
        try {
            if (wifi == null) return;
            if (on) wifi.acquire(); else if (wifi.isHeld()) wifi.release();
        } catch (RuntimeException e) { /* a phone that refuses simply keeps its normal Wi-Fi */ }
    }

    private class Phone {
        @JavascriptInterface
        public void wifi(boolean on) { hold(on); }
    }
}
