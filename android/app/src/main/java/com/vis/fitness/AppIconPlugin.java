package com.vis.fitness;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Switches the home-screen icon (a paid perk). Every icon is an activity-alias in
 * AndroidManifest.xml (.IconDefault, .IconClassic, ...); the chosen one is enabled
 * first and only then the others are disabled, so the app never has no launcher entry.
 */
@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {
    private static final String[] IDS = { "default", "graphite", "classic", "emerald", "barbell", "noir", "aurora", "chrome", "ocean", "violet", "ember", "gold", "rose" };

    private ComponentName alias(String id) {
        String name = "Icon" + Character.toUpperCase(id.charAt(0)) + id.substring(1);
        return new ComponentName(getContext().getPackageName(), "com.vis.fitness." + name);
    }

    @PluginMethod
    public void set(PluginCall call) {
        String id = call.getString("id", "default");
        boolean known = false;
        for (String i : IDS) if (i.equals(id)) known = true;
        if (!known) { call.reject("unknown icon"); return; }
        PackageManager pm = getContext().getPackageManager();
        pm.setComponentEnabledSetting(alias(id), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (String i : IDS) {
            if (!i.equals(id)) pm.setComponentEnabledSetting(alias(i), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
        call.resolve();
    }

    @PluginMethod
    public void get(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        String current = "default";
        for (String i : IDS) {
            int st = pm.getComponentEnabledSetting(alias(i));
            boolean on = st == PackageManager.COMPONENT_ENABLED_STATE_ENABLED || (st == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && i.equals("default"));
            if (on) { current = i; break; }
        }
        JSObject r = new JSObject();
        r.put("id", current);
        call.resolve(r);
    }
}
