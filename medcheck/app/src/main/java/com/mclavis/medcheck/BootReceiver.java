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
                // 이전 버전에서 울리기 시작한 알람은 시작 시각이 없으므로(0) 처음부터 delay 분을 준다.
                long started = prefs.ringStartedAt();
                long remaining = started > 0
                        ? Schedule.missedRemainingMs(started, System.currentTimeMillis(), delay)
                        : delay * 60_000L;
                AlarmScheduler.scheduleMissedCheck(context, date, slot, delay, Math.max(remaining, 60_000L));
            }
        } else {
            // 시간대 변경 등(서비스가 아직 울리는 중)에도 상태만 지우지 말고 알람도 멈춘다.
            Doses.stopAlarm(context);
        }
    }
}
