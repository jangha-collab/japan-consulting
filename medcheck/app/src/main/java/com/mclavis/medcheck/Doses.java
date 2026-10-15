package com.mclavis.medcheck;

import android.content.Context;
import android.content.Intent;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** "약 먹었어요" 처리: 기록 → 알람 정지 → 보호자 문자. 알람 화면·알림 버튼·홈 화면이 모두 이걸 부른다. */
public final class Doses {
    private Doses() {}

    /** @return 보호자에게 문자를 보낸 번호 수(테스트 알람·이미 체크된 경우 0). */
    public static int markTaken(Context context, String date, int slot) {
        Prefs prefs = new Prefs(context);
        if (prefs.isRinging() && date.equals(prefs.ringingDate()) && slot == prefs.ringingSlot()) {
            stopAlarm(context);
        }
        if (Prefs.TEST_DATE.equals(date)) return 0;
        AlarmScheduler.cancelMissedCheck(context, slot);
        DoseLog log = new DoseLog(context);
        if (log.isTaken(date, slot)) return 0;
        long now = System.currentTimeMillis();
        log.markTaken(date, slot, now);
        LocalDateTime at = LocalDateTime.ofInstant(Instant.ofEpochMilli(now), ZoneId.systemDefault());
        return SmsSender.sendToGuardians(context, Messages.taken(prefs.name(), prefs.slotMinute(slot), at));
    }

    /** 오늘 해당 슬롯을 미리(알람 전에) 체크. */
    public static int markTakenToday(Context context, int slot) {
        return markTaken(context, Schedule.dateKey(LocalDate.now()), slot);
    }

    public static void stopAlarm(Context context) {
        new Prefs(context).clearRinging();
        context.stopService(new Intent(context, AlarmService.class));
    }
}
