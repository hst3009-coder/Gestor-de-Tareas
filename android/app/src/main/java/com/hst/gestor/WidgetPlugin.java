package com.hst.gestor;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** La app deja aquí lo que el widget debe mostrar. El widget no tiene el token ni llama a Notion. */
@CapacitorPlugin(name = "GestorWidget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        String items = call.getString("items", "[]");
        Context context = getContext();
        context.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).edit().putString("items", items).apply();
        TodayWidget.refresh(context);
        call.resolve();
    }
}
