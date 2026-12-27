package si.osebni.organizator;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Po ponovnem zagonu telefona ali posodobitvi znova nastavi opomnike. */
public class Boot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { Reminders.arm(c); }
}
