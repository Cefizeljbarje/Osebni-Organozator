package si.osebni.organizator;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import android.provider.CalendarContract.Reminders;
import android.provider.ContactsContract.CommonDataKinds.Email;
import android.provider.ContactsContract.CommonDataKinds.Event;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.provider.ContactsContract.Data;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.Executor;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Koledar, stiki in lokacija neposredno iz telefona. Zadošča dovoljenje, registracija pri Googlu ni potrebna. */
final class Device {
    interface Reply { void send(String error, Object value); }
    private Device() { }

    static Object run(Context c, String type, JSONObject a) throws JSONException {
        ContentResolver r = c.getContentResolver();
        switch (type) {
            case "calendar": return calendar(r, a.getLong("from"), a.getLong("to"));
            case "eventSave": return save(r, a);
            case "eventDelete": return delete(r, a);
            default: return contacts(r);
        }
    }

    private static JSONObject calendar(ContentResolver r, long from, long to) throws JSONException {
        JSONArray cals = new JSONArray(), events = new JSONArray();
        try (Cursor q = r.query(Calendars.CONTENT_URI, new String[] { Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.CALENDAR_COLOR, Calendars.CALENDAR_ACCESS_LEVEL, Calendars.VISIBLE, Calendars.ACCOUNT_NAME, Calendars.OWNER_ACCOUNT }, null, null, null)) {
            while (q != null && q.moveToNext()) cals.put(new JSONObject().put("id", q.getString(0)).put("name", q.getString(1)).put("color", color(q.getInt(2))).put("write", q.getInt(3) >= Calendars.CAL_ACCESS_CONTRIBUTOR).put("shown", q.getInt(4) == 1).put("primary", q.getString(5) != null && q.getString(5).equals(q.getString(6))));
        }
        Uri.Builder b = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(b, from); ContentUris.appendId(b, to);
        String[] p = { Instances.EVENT_ID, Instances.CALENDAR_ID, Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.EVENT_LOCATION, Instances.DESCRIPTION, Instances.RRULE, Instances.DISPLAY_COLOR, Instances.ORGANIZER, Instances.OWNER_ACCOUNT, Instances.GUESTS_CAN_MODIFY, Instances.STATUS, Instances.ORIGINAL_ID };
        try (Cursor q = r.query(b.build(), p, Calendars.VISIBLE + "=1", null, Instances.BEGIN)) {
            while (q != null && q.moveToNext()) {
                if (q.getInt(13) == Events.STATUS_CANCELED && !q.isNull(13)) continue;
                boolean foreign = q.getString(10) != null && !q.getString(10).equals(q.getString(11)) && q.getInt(12) != 1;
                events.put(new JSONObject().put("eid", q.getString(0)).put("cal", q.getString(1)).put("title", q.getString(2)).put("begin", q.getLong(3)).put("end", q.getLong(4)).put("allDay", q.getInt(5) == 1)
                    .put("loc", q.getString(6)).put("note", q.getString(7)).put("recurring", q.getString(8) != null && !q.getString(8).isEmpty()).put("color", color(q.getInt(9))).put("ro", foreign));
            }
        }
        return new JSONObject().put("cals", cals).put("events", events);
    }
    private static String color(int v) { return String.format("#%06x", v & 0xFFFFFF); }

    private static ContentValues values(JSONObject a, boolean duration) throws JSONException {
        ContentValues v = new ContentValues();
        boolean day = a.getBoolean("allDay");
        long s = a.getLong("start"), e = a.getLong("end");
        v.put(Events.TITLE, a.getString("title")); v.put(Events.EVENT_LOCATION, a.optString("loc")); v.put(Events.DESCRIPTION, a.optString("note"));
        v.put(Events.ALL_DAY, day ? 1 : 0); v.put(Events.DTSTART, s); v.put(Events.EVENT_TIMEZONE, day ? "UTC" : TimeZone.getDefault().getID());
        if (duration) v.put(Events.DURATION, day ? "P" + (e - s) / 86400000L + "D" : "P" + (e - s) / 1000 + "S"); else v.put(Events.DTEND, e);
        return v;
    }
    private static Object save(ContentResolver r, JSONObject a) throws JSONException {
        if (a.isNull("eid")) {
            String rule = a.optString("rrule");
            ContentValues v = values(a, !rule.isEmpty());
            v.put(Events.CALENDAR_ID, a.getLong("cal"));
            if (!rule.isEmpty()) v.put(Events.RRULE, rule);
            Uri u = r.insert(Events.CONTENT_URI, v);
            if (u == null) throw new IllegalStateException();
            if (!a.isNull("remind")) {
                ContentValues m = new ContentValues();
                m.put(Reminders.EVENT_ID, ContentUris.parseId(u)); m.put(Reminders.MINUTES, a.getInt("remind")); m.put(Reminders.METHOD, Reminders.METHOD_ALERT);
                r.insert(Reminders.CONTENT_URI, m);
            }
            return true;
        }
        long id = a.getLong("eid");
        if (a.getBoolean("recurring")) { // spremeni samo to ponovitev
            requireSynced(r, id);
            ContentValues v = values(a, true);
            v.put(Events.ORIGINAL_INSTANCE_TIME, a.getLong("begin"));
            if (r.insert(ContentUris.withAppendedId(Events.CONTENT_EXCEPTION_URI, id), v) == null) throw new IllegalStateException();
        } else if (r.update(ContentUris.withAppendedId(Events.CONTENT_URI, id), values(a, false), null, null) != 1) throw new IllegalStateException();
        return true;
    }
    /** Android pri nizu brez _sync_id po spremembi ene ponovitve neha prikazovati ves niz, zato take spremembe zavrnemo. */
    private static void requireSynced(ContentResolver r, long id) {
        try (Cursor q = r.query(ContentUris.withAppendedId(Events.CONTENT_URI, id), new String[] { Events._SYNC_ID }, null, null, null)) {
            if (q == null || !q.moveToFirst() || q.isNull(0)) throw new UnsupportedOperationException();
        }
    }
    private static Object delete(ContentResolver r, JSONObject a) throws JSONException {
        long id = a.getLong("eid");
        if (a.getBoolean("recurring")) {
            requireSynced(r, id);
            ContentValues v = new ContentValues();
            v.put(Events.ORIGINAL_INSTANCE_TIME, a.getLong("begin")); v.put(Events.STATUS, Events.STATUS_CANCELED);
            if (r.insert(ContentUris.withAppendedId(Events.CONTENT_EXCEPTION_URI, id), v) == null) throw new IllegalStateException();
        } else r.delete(ContentUris.withAppendedId(Events.CONTENT_URI, id), null, null);
        return true;
    }

    private static JSONArray contacts(ContentResolver r) throws JSONException {
        Map<Long, JSONObject> m = new LinkedHashMap<>();
        String[] p = { Data.CONTACT_ID, Data.DISPLAY_NAME_PRIMARY, Data.MIMETYPE, Data.DATA1, Data.DATA2 };
        try (Cursor q = r.query(Data.CONTENT_URI, p, Data.MIMETYPE + " IN (?,?,?)", new String[] { Phone.CONTENT_ITEM_TYPE, Email.CONTENT_ITEM_TYPE, Event.CONTENT_ITEM_TYPE }, null)) {
            while (q != null && q.moveToNext()) {
                if (q.getString(1) == null || q.getString(3) == null) continue;
                String t = q.getString(2), key = Phone.CONTENT_ITEM_TYPE.equals(t) ? "tel" : Email.CONTENT_ITEM_TYPE.equals(t) ? "mail" : "bday";
                if ("bday".equals(key) && q.getInt(4) != Event.TYPE_BIRTHDAY) continue;
                JSONObject o = m.get(q.getLong(0));
                if (o == null) { o = new JSONObject().put("name", q.getString(1)); m.put(q.getLong(0), o); }
                if (!o.has(key)) o.put(key, q.getString(3));
            }
        }
        return new JSONArray(m.values());
    }

    /** Približna lokacija (za vreme) in ime kraja. */
    static void place(Context c, Executor io, Reply out) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        try {
            Location best = null;
            for (String p : lm.getProviders(true)) { Location l = lm.getLastKnownLocation(p); if (l != null && (best == null || l.getTime() > best.getTime())) best = l; }
            if (best != null && System.currentTimeMillis() - best.getTime() < 2 * 3600_000L) { name(c, io, best, out); return; }
            Location old = best;
            String p = lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : Build.VERSION.SDK_INT >= 31 && lm.isProviderEnabled(LocationManager.FUSED_PROVIDER) ? LocationManager.FUSED_PROVIDER : null;
            if (p == null) { if (old != null) name(c, io, old, out); else out.send("off", null); return; }
            if (Build.VERSION.SDK_INT >= 30) lm.getCurrentLocation(p, null, io, l -> { if (l != null || old != null) name(c, io, l != null ? l : old, out); else out.send("off", null); });
            else lm.requestSingleUpdate(p, new LocationListener() {
                @Override public void onLocationChanged(Location l) { name(c, io, l, out); }
                @Override public void onStatusChanged(String s, int i, Bundle b) { }
                @Override public void onProviderEnabled(String s) { }
                @Override public void onProviderDisabled(String s) { }
            }, Looper.getMainLooper());
        } catch (SecurityException | IllegalArgumentException e) { out.send("denied", null); }
    }
    private static void name(Context c, Executor io, Location l, Reply out) {
        io.execute(() -> {
            String n = "";
            try {
                List<Address> a = new Geocoder(c, new Locale("sl", "SI")).getFromLocation(l.getLatitude(), l.getLongitude(), 1);
                if (a != null && !a.isEmpty()) { Address x = a.get(0); n = x.getLocality() != null ? x.getLocality() : x.getSubAdminArea() != null ? x.getSubAdminArea() : ""; }
            } catch (Exception e) { /* brez povezave: ime ostane prazno */ }
            try { out.send(null, new JSONObject().put("lat", Math.round(l.getLatitude() * 100) / 100.0).put("lon", Math.round(l.getLongitude() * 100) / 100.0).put("name", n)); } catch (JSONException e) { out.send("failed", null); }
        });
    }
}
