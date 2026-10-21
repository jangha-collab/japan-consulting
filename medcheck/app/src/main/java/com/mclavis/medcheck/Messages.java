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

    // ---- 보호자 앱(ntfy) 푸시 ----

    public static String titleTaken(String name) {
        return name + " 약 복용 완료";
    }

    public static String titleMissed(String name) {
        return name + " 미복용 — 확인 필요";
    }

    public static String titleTest() {
        return "약 먹었어요 연결 테스트";
    }

    public static String testPush(String name) {
        return "연결되었습니다. " + name + "께서 약을 드시면 이 앱으로 알려 드려요.";
    }

    /** 보호자에게 보낼 연결 안내(카톡 등으로 공유). */
    public static String connectGuide(String name, String topic) {
        return "[약 먹었어요] " + name + " 복약 알림 받는 방법\n\n"
                + "1. Play 스토어(아이폰은 앱스토어)에서 'ntfy' 앱 설치\n"
                + "   https://play.google.com/store/apps/details?id=io.heckel.ntfy\n"
                + "2. ntfy 앱에서 + 버튼 → 주제 이름에 아래 코드 입력 → 구독\n\n"
                + topic + "\n\n"
                + "앱 없이 보려면: https://ntfy.sh/" + topic;
    }

    /** ntfy 발송용 JSON. */
    public static String pushJson(String topic, String title, String message, int priority) {
        return "{\"topic\":" + json(topic) + ",\"title\":" + json(title) + ",\"message\":" + json(message)
                + ",\"priority\":" + priority + ",\"tags\":[\"pill\"]}";
    }

    static String json(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.append('"').toString();
    }

    private static String ampm(int h) {
        return h < 12 ? "오전" : "오후";
    }

    private static int hour12(int h) {
        int r = h % 12;
        return r == 0 ? 12 : r;
    }
}
