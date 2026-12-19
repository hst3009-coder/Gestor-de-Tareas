package com.hst.gestor;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Widget de inicio: lo de hoy y lo vencido, según la última vez que se abrió la app. */
public class TodayWidget extends AppWidgetProvider {

    static final String PREFS = "widget";
    private static final int[] ROWS = { R.id.row1, R.id.row2, R.id.row3, R.id.row4, R.id.row5 };

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class));
        for (int id : ids) manager.updateAppWidget(id, render(context));
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, render(context));
    }

    private static RemoteViews render(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        Date now = new Date();
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now);
        views.setTextViewText(R.id.title, "Hoy · " + new SimpleDateFormat("EEE d MMM", new Locale("es", "DO")).format(now));

        int count = 0;
        try {
            JSONArray items = new JSONArray(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("items", "[]"));
            // Dos vueltas: primero lo de hoy, para que lo vencido no lo tape.
            for (int i = 0; i < items.length() * 2; i++) {
                JSONObject item = items.getJSONObject(i % items.length());
                String day = item.getString("day");
                boolean overduePass = i >= items.length();
                if (overduePass ? day.compareTo(today) >= 0 : !day.equals(today)) continue;
                if (count < ROWS.length) {
                    String extra = day.compareTo(today) < 0 ? "vencida" : item.optString("time", "");
                    views.setTextViewText(ROWS[count], "•  " + item.getString("title") + (extra.isEmpty() ? "" : "  ·  " + extra));
                }
                count++;
            }
        } catch (JSONException ignored) {
            // Sin datos legibles el widget queda vacío.
        }
        for (int i = 0; i < ROWS.length; i++) views.setViewVisibility(ROWS[i], i < count ? View.VISIBLE : View.GONE);

        String foot = count == 0 ? "Nada para hoy" : count > ROWS.length ? "y " + (count - ROWS.length) + " más" : "";
        views.setTextViewText(R.id.foot, foot);
        views.setViewVisibility(R.id.foot, foot.isEmpty() ? View.GONE : View.VISIBLE);

        Intent open = new Intent(context, MainActivity.class);
        views.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE));
        return views;
    }
}
