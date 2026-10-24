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
            // 재부팅·업데이트로 지워진 미복용 확인을 남은 시간만큼 다시 예약(이미 지났으면 1분 뒤).
            int delay = prefs.missedDelayMinutes();
            if (delay > 0 && !prefs.missedSent(date, slot)) {
                long remaining = Schedule.missedRemainingMs(prefs.ringStartedAt(), System.currentTimeMillis(), delay);
                AlarmScheduler.scheduleMissedCheck(context, date, slot, delay, Math.max(remaining, 60_000L));
            }
        } else {
            prefs.clearRinging();
        }
    }
}
