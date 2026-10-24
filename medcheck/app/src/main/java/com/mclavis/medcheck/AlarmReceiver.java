package com.mclavis.medcheck;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.LocalDate;

/** 알람 시각·미복용 확인·알림의 "약 먹었어요" 버튼을 처리한다. */
public class AlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_ALARM = "com.mclavis.medcheck.ALARM";
    public static final String ACTION_RING = "com.mclavis.medcheck.RING";
    public static final String ACTION_MISSED = "com.mclavis.medcheck.MISSED";
    public static final String ACTION_TAKEN = "com.mclavis.medcheck.TAKEN";
    public static final String EXTRA_SLOT = "slot";
    public static final String EXTRA_DATE = "date";
    public static final String EXTRA_DELAY = "delay";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        int slot = intent.getIntExtra(EXTRA_SLOT, 0);
        switch (action) {
            case ACTION_ALARM: {
                // 정해진 시각: 내일 알람을 먼저 예약해 둔다.
                AlarmScheduler.scheduleAll(context);
                String today = Schedule.dateKey(LocalDate.now());
                if (new DoseLog(context).isTaken(today, slot)) return; // 미리 체크함
                AlarmService.start(context, today, slot);
                int delay = new Prefs(context).missedDelayMinutes();
                if (delay > 0) AlarmScheduler.scheduleMissedCheck(context, today, slot, delay);
                break;
            }
            case ACTION_RING: {
                String date = intent.getStringExtra(EXTRA_DATE);
                if (date == null) return;
                if (Prefs.TEST_DATE.equals(date)) {
                    // 실제 알람이 울리는 중이면 테스트로 덮어쓰지 않는다(덮어쓰면 실제 복용 기록이 안 됨).
                    if (AlarmService.isRinging(context)) return;
                } else if (new DoseLog(context).isTaken(date, slot)) {
                    return;
                }
                AlarmService.start(context, date, slot);
                break;
            }
            case ACTION_MISSED: {
                String date = intent.getStringExtra(EXTRA_DATE);
                if (date == null || new DoseLog(context).isTaken(date, slot)) return;
                Prefs prefs = new Prefs(context);
                if (prefs.missedSent(date, slot)) return;
                prefs.markMissedSent(date, slot);
                Guardians.notify(context, Messages.titleMissed(prefs.name()),
                        Messages.missed(prefs.name(), prefs.slotMinute(slot),
                                intent.getIntExtra(EXTRA_DELAY, prefs.missedDelayMinutes())),
                        Guardians.PRIORITY_URGENT, goAsync());
                break;
            }
            case ACTION_TAKEN: {
                String date = intent.getStringExtra(EXTRA_DATE);
                if (date != null) Doses.markTaken(context, date, slot, goAsync());
                break;
            }
            default:
                break;
        }
    }
}
