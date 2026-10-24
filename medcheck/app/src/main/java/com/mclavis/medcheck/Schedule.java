package com.mclavis.medcheck;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;

/**
 * 알람 시각 계산(안드로이드 의존성 없는 순수 로직 — 단위 테스트 대상).
 * 시각은 "자정부터 몇 분"(minuteOfDay)으로 다룬다. 예: 오전 11시 = 660, 오후 7시 = 1140.
 */
public final class Schedule {
    private Schedule() {}

    /** now 이후(같은 시각 제외) 처음 오는 minuteOfDay 시각. 오늘 이미 지났으면 내일. */
    public static ZonedDateTime nextOccurrence(ZonedDateTime now, int minuteOfDay) {
        ZonedDateTime today = now.toLocalDate()
                .atTime(LocalTime.of(minuteOfDay / 60, minuteOfDay % 60))
                .atZone(now.getZone());
        return today.isAfter(now) ? today : today.plusDays(1);
    }

    /**
     * 지금 시각에 "울리고 있어야 할" 슬롯: 오늘 이미 지난 알람 중 가장 늦은 것. 없으면 -1.
     * 재부팅 등으로 알람이 끊겼을 때, 아직 복용 체크가 안 된 슬롯을 다시 울리는 데 쓴다.
     */
    public static int dueSlot(LocalTime now, int[] slotMinutes) {
        int nowMin = now.getHour() * 60 + now.getMinute();
        int best = -1;
        for (int i = 0; i < slotMinutes.length; i++) {
            if (slotMinutes[i] <= nowMin && (best < 0 || slotMinutes[i] > slotMinutes[best])) best = i;
        }
        return best;
    }

    /** slot 을 minuteOfDay 로 바꾸면 다른 회차와 같은 시각이 되는지(같은 시각 두 알람은 하나가 묻힌다). */
    public static boolean conflicts(int[] slotMinutes, int slot, int minuteOfDay) {
        for (int i = 0; i < slotMinutes.length; i++) {
            if (i != slot && slotMinutes[i] == minuteOfDay) return true;
        }
        return false;
    }

    /** 알람이 startedAtMs 에 울리기 시작했을 때, 미복용 알림까지 남은 시간(ms). 이미 지났으면 0. */
    public static long missedRemainingMs(long startedAtMs, long nowMs, int delayMinutes) {
        return Math.max(0, startedAtMs + delayMinutes * 60_000L - nowMs);
    }

    /** 날짜 저장 키 (yyyy-MM-dd). */
    public static String dateKey(LocalDate d) {
        return d.toString();
    }
}
