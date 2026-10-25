package com.mclavis.medcheck;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** "약 먹었어요" 처리: 기록 → 알람 정지 → 보호자 알림(푸시·문자). 알람 화면·알림 버튼·홈 화면이 모두 이걸 부른다. */
public final class Doses {
    private Doses() {}

    /** @return 새로 기록하고 보호자에게 알렸으면 true(테스트 알람·이미 체크된 경우 false). */
    public static boolean markTaken(Context context, String date, int slot) {
        return markTaken(context, date, slot, null);
    }

    /** pending: 리시버에서 부를 때 goAsync() 결과 — 보호자 알림 발송이 끝나면 finish 된다. */
    public static boolean markTaken(Context context, String date, int slot, BroadcastReceiver.PendingResult pending) {
        boolean recorded;
        try {
            recorded = record(context, date, slot);
        } catch (RuntimeException e) {
            if (pending != null) pending.finish();
            throw e;
        }
        if (recorded) {
            notifyTaken(context, slot, pending);
        } else if (pending != null) {
            pending.finish();
        }
        return recorded;
    }

    private static boolean record(Context context, String date, int slot) {
        Prefs prefs = new Prefs(context);
        if (prefs.isRinging() && date.equals(prefs.ringingDate()) && slot == prefs.ringingSlot()) {
            stopAlarm(context);
        }
        if (Prefs.TEST_DATE.equals(date)) return false;
        AlarmScheduler.cancelMissedCheck(context, slot);
        DoseLog log = new DoseLog(context);
        if (log.isTaken(date, slot)) return false;
        log.markTaken(date, slot, System.currentTimeMillis());
        return true;
    }

    private static void notifyTaken(Context context, int slot, BroadcastReceiver.PendingResult pending) {
        Prefs prefs = new Prefs(context);
        LocalDateTime at = LocalDateTime.ofInstant(Instant.now(), ZoneId.systemDefault());
        Guardians.notify(context, Messages.titleTaken(prefs.name()),
                Messages.taken(prefs.name(), prefs.slotMinute(slot), at), Guardians.PRIORITY_DEFAULT, pending);
    }

    /** 오늘 해당 슬롯을 미리(알람 전에) 체크. */
    public static boolean markTakenToday(Context context, int slot) {
        return markTaken(context, Schedule.dateKey(LocalDate.now()), slot);
    }

    public static void stopAlarm(Context context) {
        new Prefs(context).clearRinging();
        context.stopService(new Intent(context, AlarmService.class));
    }
}
