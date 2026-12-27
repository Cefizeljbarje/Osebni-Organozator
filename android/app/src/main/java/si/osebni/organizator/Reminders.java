package si.osebni.organizator;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Opomniki, ki se sprožijo tudi, ko je aplikacija zaprta. Seznam pripravi js/app.js. */
public class Reminders extends BroadcastReceiver {
    private static final String KEY = "list";
    private static final long LATE = 12 * 3600_000L;

    private static JSONArray load(Context c) {
        try { return new JSONArray(c.getSharedPreferences("reminders", 0).getString(KEY, "[]")); } catch (JSONException e) { return new JSONArray(); }
    }
    private static void store(Context c, JSONArray a) { c.getSharedPreferences("reminders", 0).edit().putString(KEY, a.toString()).commit(); }

    private static PendingIntent pi(Context c, String id) {
        Intent i = new Intent(c, Reminders.class).setData(Uri.fromParts("org", id, null));
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Zamenja ves seznam; kar je že zapadlo, a še ni bilo prikazano, prikaže takoj. */
    static synchronized void replace(Context c, String json) throws JSONException {
        JSONArray next = new JSONArray(json), old = load(c);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        long now = System.currentTimeMillis();
        for (int k = 0; k < old.length(); k++) {
            JSONObject o = old.getJSONObject(k);
            am.cancel(pi(c, o.getString("id")));
            if (o.getLong("at") <= now) show(c, o);
        }
        store(c, next);
        arm(c);
    }

    static synchronized void arm(Context c) {
        JSONArray a = load(c), keep = new JSONArray();
        AlarmManager am = c.getSystemService(AlarmManager.class);
        long now = System.currentTimeMillis();
        for (int k = 0; k < a.length(); k++) {
            JSONObject o = a.optJSONObject(k);
            if (o == null) continue;
            long at = o.optLong("at");
            if (at <= now) { if (now - at < LATE) show(c, o); continue; }
            keep.put(o);
            PendingIntent p = pi(c, o.optString("id"));
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        }
        store(c, keep);
    }

    @Override public void onReceive(Context c, Intent i) { arm(c); }

    private static void show(Context c, JSONObject o) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("reminders", "Opomniki", NotificationManager.IMPORTANCE_HIGH));
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(o.optString("id"), 1, new Notification.Builder(c, "reminders").setSmallIcon(R.drawable.ic_notif).setColor(0xFF17545A)
            .setContentTitle(o.optString("title")).setContentText(o.optString("body")).setWhen(o.optLong("at")).setShowWhen(true).setContentIntent(open).setAutoCancel(true).build());
    }
}
