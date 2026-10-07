package com.mclavis.carecam;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * 1초 동안의 가속도(중력 포함) 측정값을 웹 코드의 summarizeMotion(src/sensors/motionSampler.ts)과
 * 같은 방식으로 요약한다. 결과는 FeatureSample 의 움직임 필드와 같은 이름을 쓴다.
 */
final class MotionSummarizer {
    private final List<float[]> readings = new ArrayList<>();

    synchronized void add(float x, float y, float z) {
        readings.add(new float[] {x, y, z});
    }

    /** 지난 1초 요약을 JSON 으로 돌려주고 버퍼를 비운다. 측정값이 없으면 null. */
    synchronized JSONObject takeSecond(long t) throws JSONException {
        if (readings.isEmpty()) return null;
        int n = readings.size();
        double[] mags = new double[n];
        double sum = 0, ax = 0, ay = 0, az = 0;
        for (int i = 0; i < n; i++) {
            float[] r = readings.get(i);
            mags[i] = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]);
            sum += mags[i];
            ax += r[0];
            ay += r[1];
            az += r[2];
        }
        double mean = sum / n;
        double variance = 0, peak = mags[0], min = mags[0], jerk = 0;
        for (int i = 0; i < n; i++) {
            variance += (mags[i] - mean) * (mags[i] - mean);
            peak = Math.max(peak, mags[i]);
            min = Math.min(min, mags[i]);
            if (i > 0) jerk = Math.max(jerk, Math.abs(mags[i] - mags[i - 1]));
        }
        variance /= n;
        double pitch = Math.toDegrees(Math.atan2(Math.hypot(ax, az), Math.abs(ay)));
        readings.clear();

        JSONObject o = new JSONObject();
        o.put("t", t);
        o.put("accelPeak", round(peak));
        o.put("accelMin", round(min));
        o.put("accelJerk", round(jerk));
        o.put("activity", round(Math.sqrt(variance)));
        o.put("pitchDeg", round(pitch));
        return o;
    }

    private static double round(double v) {
        return Math.round(v * 100) / 100.0;
    }
}
