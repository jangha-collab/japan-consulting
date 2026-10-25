package com.mclavis.medcheck;

import android.content.Context;
import android.content.SharedPreferences;

/** 복용 기록: (날짜, 슬롯) → 체크한 시각(epoch ms). 기기 안에만 저장된다. */
public final class DoseLog {
    private final SharedPreferences sp;

    public DoseLog(Context context) {
        sp = context.getApplicationContext().getSharedPreferences("doses", Context.MODE_PRIVATE);
    }

    private static String key(String date, int slot) {
        return date + "_" + slot;
    }

    public boolean isTaken(String date, int slot) {
        return sp.contains(key(date, slot));
    }

    /** 체크 시각(epoch ms), 없으면 0. */
    public long takenAt(String date, int slot) {
        return sp.getLong(key(date, slot), 0);
    }

    public void markTaken(String date, int slot, long epochMs) {
        sp.edit().putLong(key(date, slot), epochMs).apply();
    }
}
