package com.mclavis.medcheck;

import java.time.LocalDateTime;

/** 보호자 문자·화면 문구 (안드로이드 의존성 없는 순수 로직 — 단위 테스트 대상). */
public final class Messages {
    private Messages() {}

    /** 예: 660 → "오전 11시", 1170 → "오후 7시 30분", 0 → "오전 12시". */
    public static String slotLabel(int minuteOfDay) {
        int h = minuteOfDay / 60, m = minuteOfDay % 60;
        String s = ampm(h) + " " + hour12(h) + "시";
        return m == 0 ? s : s + " " + m + "분";
    }

    /** 예: 11:03 → "오전 11:03", 12:05 → "오후 12:05", 0:07 → "오전 12:07". */
    public static String clock(int hour, int minute) {
        return ampm(hour) + " " + hour12(hour) + ":" + (minute < 10 ? "0" : "") + minute;
    }

    public static String taken(String name, int slotMinute, LocalDateTime takenAt) {
        return "[약 알림] " + name + "께서 " + slotLabel(slotMinute) + " 약을 드셨어요. ("
                + takenAt.getMonthValue() + "월 " + takenAt.getDayOfMonth() + "일 "
                + clock(takenAt.getHour(), takenAt.getMinute()) + " 확인)";
    }

    public static String missed(String name, int slotMinute, int minutesLate) {
        return "[약 알림] " + name + "께서 " + slotLabel(slotMinute) + " 약을 아직 안 드셨어요. "
                + "알람이 " + minutesLate + "분째 울리고 있어요. 전화로 확인해 주세요.";
    }

    public static String test(String name) {
        return "[약 알림] 테스트 문자입니다. " + name + "께서 약을 드시면 이 번호로 알려 드려요.";
    }

    private static String ampm(int h) {
        return h < 12 ? "오전" : "오후";
    }

    private static int hour12(int h) {
        int r = h % 12;
        return r == 0 ? 12 : r;
    }
}
