package com.mclavis.medcheck;

import android.content.BroadcastReceiver;
import android.content.Context;

/** 보호자 알림을 한 곳에서: ntfy 푸시(기본) + 문자(권한·번호가 있을 때). */
public final class Guardians {
    public static final int PRIORITY_DEFAULT = 3;
    public static final int PRIORITY_HIGH = 4;
    public static final int PRIORITY_URGENT = 5;

    private Guardians() {}

    /**
     * 푸시는 백그라운드 스레드에서 보내고, 끝나면 pending(리시버의 goAsync 결과)을 finish 한다.
     * 문자는 권한과 번호가 있을 때만 바로 보낸다.
     */
    public static void notify(Context context, String title, String text, int priority,
                              BroadcastReceiver.PendingResult pending) {
        Context app = context.getApplicationContext();
        SmsSender.sendToGuardians(app, text);
        String topic = new Prefs(app).pushTopic();
        new Thread(() -> {
            try {
                PushSender.sendBlocking(topic, title, text, priority);
            } finally {
                if (pending != null) pending.finish();
            }
        }, "guardian-push").start();
    }
}
