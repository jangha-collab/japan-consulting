package com.mclavis.medcheck;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.LocalDate;

/** 재부팅·시간 변경·앱 업데이트 후 알람을 다시 예약하고, 울리던 알람(미체크)은 다시 울린다. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        AlarmScheduler.scheduleAll(context);
        Prefs prefs = new Prefs(context);
        if (!prefs.isRinging()) return;
        String date = prefs.ringingDate();
        int slot = prefs.ringingSlot();
        boolean today = Schedule.dateKey(LocalDate.now()).equals(date);
        if (today && !new DoseLog(context).isTaken(date, slot)) {
            AlarmScheduler.ringSoon(context, date, slot, 5);
        } else {
            prefs.clearRinging();
        }
    }
}
