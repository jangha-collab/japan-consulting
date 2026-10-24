package com.mclavis.medcheck;

import android.content.Context;
import android.content.SharedPreferences;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** 설정값(알람 시각, 보호자 번호 등)과 "지금 울리는 중인 알람" 상태. */
public final class Prefs {
    public static final int SLOT_COUNT = 2;
    private static final int[] DEFAULT_SLOTS = {11 * 60, 19 * 60};
    /** 테스트 알람은 이 날짜 키로 울린다(복용 기록·보호자 문자 없음). */
    public static final String TEST_DATE = "TEST";

    private final SharedPreferences sp;

    public Prefs(Context context) {
        sp = context.getApplicationContext().getSharedPreferences("settings", Context.MODE_PRIVATE);
        if (!sp.contains("installDate")) {
            sp.edit().putString("installDate", Schedule.dateKey(LocalDate.now())).apply();
        }
    }

    public int slotMinute(int slot) {
        return sp.getInt("slot" + slot, DEFAULT_SLOTS[slot]);
    }

    public int[] slotMinutes() {
        int[] r = new int[SLOT_COUNT];
        for (int i = 0; i < SLOT_COUNT; i++) r[i] = slotMinute(i);
        return r;
    }

    public void setSlotMinute(int slot, int minuteOfDay) {
        sp.edit().putInt("slot" + slot, minuteOfDay).apply();
    }

    /** 문자에 쓰는 호칭. 기본 "어머니". */
    public String name() {
        return sp.getString("name", "어머니");
    }

    public void setName(String name) {
        sp.edit().putString("name", name.trim().isEmpty() ? "어머니" : name.trim()).apply();
    }

    public List<String> guardians() {
        List<String> r = new ArrayList<>();
        for (String s : sp.getString("guardians", "").split("\n")) {
            if (!s.trim().isEmpty()) r.add(s.trim());
        }
        return r;
    }

    public void setGuardians(List<String> numbers) {
        sp.edit().putString("guardians", String.join("\n", numbers)).apply();
    }

    /**
     * 보호자 ntfy 앱이 구독할 연결 코드(주제 이름). 처음 한 번 무작위로 만들어 저장한다.
     * 추측할 수 없을 만큼 길게 만들어, 코드를 아는 사람만 알림을 볼 수 있다.
     */
    public String pushTopic() {
        String t = sp.getString("pushTopic", null);
        if (t != null) return t;
        String alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
        SecureRandom r = new SecureRandom();
        StringBuilder b = new StringBuilder("medcheck-");
        for (int i = 0; i < 16; i++) b.append(alphabet.charAt(r.nextInt(alphabet.length())));
        t = b.toString();
        sp.edit().putString("pushTopic", t).apply();
        return t;
    }

    /** 알람 후 몇 분이 지나도 체크가 없으면 보호자에게 미복용 문자를 보낼지. 0 = 보내지 않음. */
    public int missedDelayMinutes() {
        return sp.getInt("missedDelay", 30);
    }

    public void setMissedDelayMinutes(int minutes) {
        sp.edit().putInt("missedDelay", minutes).apply();
    }

    public LocalDate installDate() {
        return LocalDate.parse(sp.getString("installDate", Schedule.dateKey(LocalDate.now())));
    }

    // ---- 지금 울리는 중인 알람 (재부팅·화면 복구용) ----

    /** 같은 알람을 다시 띄울 때(알림 재표시·서비스 재시작)는 처음 울린 시각을 유지한다. */
    public void setRinging(String date, int slot) {
        if (date.equals(ringingDate()) && slot == ringingSlot()) return;
        sp.edit().putString("ringDate", date).putInt("ringSlot", slot)
                .putLong("ringStartedAt", System.currentTimeMillis()).apply();
    }

    /** 지금 알람이 처음 울리기 시작한 시각(epoch ms). 모르면 0. */
    public long ringStartedAt() {
        return sp.getLong("ringStartedAt", 0);
    }

    /** 이 날짜·회차의 미복용 알림을 이미 보냈는지(재부팅 후 재예약 시 중복 방지). */
    public boolean missedSent(String date, int slot) {
        return (date + "_" + slot).equals(sp.getString("missedSent", null));
    }

    /** 마지막으로 보낸 것 하나만 기억한다(재예약되는 건 지금 울리는 알람뿐이라 충분하고, 키가 쌓이지 않는다). */
    public void markMissedSent(String date, int slot) {
        sp.edit().putString("missedSent", date + "_" + slot).apply();
    }

    public void clearRinging() {
        sp.edit().remove("ringDate").putInt("ringSlot", -1).apply();
    }

    public boolean isRinging() {
        return ringingSlot() >= 0 && ringingDate() != null;
    }

    public String ringingDate() {
        return sp.getString("ringDate", null);
    }

    public int ringingSlot() {
        return sp.getInt("ringSlot", -1);
    }
}
