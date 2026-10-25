package com.mclavis.medcheck;

import android.util.Log;
import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * 보호자 휴대폰의 무료 ntfy 앱으로 푸시 알림을 보낸다(서버·가입 없음).
 * 보호자는 ntfy 앱에서 이 휴대폰의 연결 코드(주제 이름)를 구독한다.
 */
public final class PushSender {
    private static final String TAG = "MedCheckPush";
    private static final String SERVER = "https://ntfy.sh/";
    private static final int TIMEOUT_MS = 6000;
    /** 첫 시도 후 재시도 간격. 리시버(goAsync) 제한 시간 안에 끝나도록 짧게 둔다. */
    private static final long[] RETRY_DELAYS_MS = {3000, 10000};

    private PushSender() {}

    /** 현재 스레드에서 보낸다(네트워크라 메인 스레드에서 부르면 안 됨). 성공하면 true. */
    public static boolean sendBlocking(String topic, String title, String message, int priority) {
        byte[] body = Messages.pushJson(topic, title, message, priority).getBytes(StandardCharsets.UTF_8);
        for (int attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
            if (attempt > 0) {
                try {
                    Thread.sleep(RETRY_DELAYS_MS[attempt - 1]);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return false;
                }
            }
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(SERVER).openConnection();
                c.setConnectTimeout(TIMEOUT_MS);
                c.setReadTimeout(TIMEOUT_MS);
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream os = c.getOutputStream()) {
                    os.write(body);
                }
                int code = c.getResponseCode();
                if (code >= 200 && code < 300) return true;
                Log.w(TAG, "푸시 실패 HTTP " + code);
            } catch (IOException | RuntimeException e) {
                // 백그라운드 스레드에서 잡지 못한 예외는 앱을 종료시키므로 모두 잡는다.
                Log.w(TAG, "푸시 실패 (시도 " + (attempt + 1) + ")", e);
            } finally {
                if (c != null) c.disconnect();
            }
        }
        return false;
    }
}
