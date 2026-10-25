package com.mclavis.medcheck;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.time.ZonedDateTime;

/** AlarmManager 예약. setAlarmClock 은 절전(도즈) 중에도 정확한 시각에 울린다. */
public final class AlarmScheduler {
    private static final int RC_MISSED = 100;
    private static final int RC_RECOVER = 200;

    private AlarmScheduler() {}

    /** 모든 슬롯의 다음 알람을 (다시) 예약한다. 여러 번 불러도 안전하다. */
    public static void scheduleAll(Context context) {
        Prefs prefs = new Prefs(context);
        ZonedDateTime now = ZonedDateTime.now();
        for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
            ZonedDateTime next = Schedule.nextOccurrence(now, prefs.slotMinute(slot));
            Intent i = new Intent(context, AlarmReceiver.class)
                    .setAction(AlarmReceiver.ACTION_ALARM)
                    .putExtra(AlarmReceiver.EXTRA_SLOT, slot);
            setAlarmClock(context, next.toInstant().toEpochMilli(), broadcast(context, slot, i));
        }
    }

    /** 다음 알람 시각(epoch ms) — 화면 표시용. */
    public static long nextAlarmMillis(Context context) {
        Prefs prefs = new Prefs(context);
        ZonedDateTime now = ZonedDateTime.now();
        long best = Long.MAX_VALUE;
        for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
            best = Math.min(best, Schedule.nextOccurrence(now, prefs.slotMinute(slot)).toInstant().toEpochMilli());
        }
        return best;
    }

    /** 알람 후 delay 분 뒤 미복용 확인. */
    public static void scheduleMissedCheck(Context context, String date, int slot, int delayMinutes) {
        scheduleMissedCheck(context, date, slot, delayMinutes, delayMinutes * 60_000L);
    }

    /** delayMinutes 는 문구용(알람 몇 분째), inMs 뒤에 확인한다(재부팅 후 남은 시간만큼 다시 예약할 때). */
    public static void scheduleMissedCheck(Context context, String date, int slot, int delayMinutes, long inMs) {
        Intent i = new Intent(context, AlarmReceiver.class)
                .setAction(AlarmReceiver.ACTION_MISSED)
                .putExtra(AlarmReceiver.EXTRA_DATE, date)
                .putExtra(AlarmReceiver.EXTRA_SLOT, slot)
                .putExtra(AlarmReceiver.EXTRA_DELAY, delayMinutes);
        long at = System.currentTimeMillis() + inMs;
        setExact(context, at, broadcast(context, RC_MISSED + slot, i));
    }

    public static void cancelMissedCheck(Context context, int slot) {
        Intent i = new Intent(context, AlarmReceiver.class).setAction(AlarmReceiver.ACTION_MISSED);
        alarmManager(context).cancel(broadcast(context, RC_MISSED + slot, i));
    }

    /**
     * 몇 초 뒤 알람을 다시 울린다(재부팅 복구·테스트 알람). 부팅 직후에는 포그라운드 서비스를 바로 시작할 수 없어
     * (안드로이드 15+) 알람을 거쳐 시작한다.
     */
    public static void ringSoon(Context context, String date, int slot, int seconds) {
        Intent i = new Intent(context, AlarmReceiver.class)
                .setAction(AlarmReceiver.ACTION_RING)
                .putExtra(AlarmReceiver.EXTRA_DATE, date)
                .putExtra(AlarmReceiver.EXTRA_SLOT, slot);
        setAlarmClock(context, System.currentTimeMillis() + seconds * 1000L, broadcast(context, RC_RECOVER, i));
    }

    private static PendingIntent broadcast(Context context, int requestCode, Intent intent) {
        return PendingIntent.getBroadcast(context, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static AlarmManager alarmManager(Context context) {
        return context.getSystemService(AlarmManager.class);
    }

    public static boolean canScheduleExact(Context context) {
        return Build.VERSION.SDK_INT < 31 || alarmManager(context).canScheduleExactAlarms();
    }

    private static void setAlarmClock(Context context, long at, PendingIntent op) {
        AlarmManager am = alarmManager(context);
        PendingIntent show = PendingIntent.getActivity(context, 0,
                new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), op);
        } catch (SecurityException e) {
            // 정확한 알람 권한이 꺼져 있으면 최대한 가깝게라도 울린다.
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op);
        }
    }

    private static void setExact(Context context, long at, PendingIntent op) {
        AlarmManager am = alarmManager(context);
        try {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op);
        }
    }
}
