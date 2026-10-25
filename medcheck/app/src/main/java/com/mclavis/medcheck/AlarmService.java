package com.mclavis.medcheck;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;

/**
 * 알람을 울리는 포그라운드 서비스. "약 먹었어요"를 눌러 Doses.markTaken → stopService 될 때까지
 * 알람음(무한 반복)과 진동을 멈추지 않는다.
 */
public class AlarmService extends Service {
    private static final String TAG = "MedCheckAlarm";
    private static final String CHANNEL = "medicine_alarm";
    private static final int NOTIFICATION_ID = 1;
    private static final String ACTION_REPOST = "com.mclavis.medcheck.REPOST";

    /** 이 프로세스에서 알람 서비스가 실제로 울리는 중인지(강제 종료 뒤 남은 울림 표시와 구별). */
    static volatile boolean running;

    /** 실제로 울리는 중이면 true. 울림 표시만 남아 있고 서비스가 없으면 그 표시를 지운다. */
    public static boolean isRinging(Context context) {
        Prefs prefs = new Prefs(context);
        if (!prefs.isRinging()) return false;
        if (running) return true;
        prefs.clearRinging();
        return false;
    }

    private MediaPlayer player;
    private Vibrator vibrator;
    private static final long REOPEN_MS = 60_000;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private View overlay;
    private String date;
    private int slot = -1;

    public static void start(Context context, String date, int slot) {
        Intent i = new Intent(context, AlarmService.class)
                .putExtra(AlarmReceiver.EXTRA_DATE, date)
                .putExtra(AlarmReceiver.EXTRA_SLOT, slot);
        context.startForegroundService(i);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Prefs prefs = new Prefs(this);
        if (intent != null && intent.getStringExtra(AlarmReceiver.EXTRA_DATE) != null) {
            date = intent.getStringExtra(AlarmReceiver.EXTRA_DATE);
            slot = intent.getIntExtra(AlarmReceiver.EXTRA_SLOT, 0);
        } else if (prefs.isRinging()) {
            // 시스템이 서비스를 재시작했거나(START_STICKY) 알림을 다시 띄우는 경우
            date = prefs.ringingDate();
            slot = prefs.ringingSlot();
        }
        if (date == null || slot < 0) {
            stopSelf();
            return START_NOT_STICKY;
        }
        prefs.setRinging(date, slot);
        running = true;
        Notification n = buildNotification(prefs);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, n);
            }
        } catch (RuntimeException e) {
            // 다른 앱(넷플릭스 등)이 메모리를 많이 써서 시스템이 이 서비스를 백그라운드에서 다시 시작하면
            // 안드로이드 12+ 는 포그라운드 시작을 막는다(ForegroundServiceStartNotAllowedException → 앱 종료).
            // 앱을 죽이지 말고, 포그라운드 시작이 허용되는 알람시계 알람으로 1초 뒤 다시 울린다.
            Log.w(TAG, "포그라운드 시작 불가 — 알람으로 다시 울림", e);
            running = false;
            AlarmScheduler.ringSoon(this, date, slot, 1);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (intent == null || !ACTION_REPOST.equals(intent.getAction())) {
            startSound();
            startVibration();
            openAlarmScreen();
            handler.removeCallbacks(reopen);
            handler.postDelayed(reopen, REOPEN_MS);
        }
        return START_STICKY;
    }

    private Notification buildNotification(Prefs prefs) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, "약 먹을 시간 알람", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null); // 소리는 서비스가 직접 반복 재생
        ch.enableVibration(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ch.setBypassDnd(true);
        nm.createNotificationChannel(ch);

        PendingIntent screen = PendingIntent.getActivity(this, 0, alarmScreenIntent(),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent taken = PendingIntent.getBroadcast(this, 1,
                new Intent(this, AlarmReceiver.class)
                        .setAction(AlarmReceiver.ACTION_TAKEN)
                        .putExtra(AlarmReceiver.EXTRA_DATE, date)
                        .putExtra(AlarmReceiver.EXTRA_SLOT, slot),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // 안드로이드 14+ 에서는 알림을 밀어 지울 수 있어, 지우면 바로 다시 띄운다(소리는 계속 울림).
        PendingIntent repost = PendingIntent.getService(this, 2,
                new Intent(this, AlarmService.class).setAction(ACTION_REPOST),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        String title = "💊 " + Messages.slotLabel(prefs.slotMinute(slot)) + " 약 드실 시간이에요";
        if (Prefs.TEST_DATE.equals(date)) title = "🔔 테스트 알람";
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_pill)
                .setContentTitle(title)
                .setContentText("약을 드신 뒤 '약 먹었어요'를 눌러 주세요")
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(screen)
                .setFullScreenIntent(screen, true)
                .setDeleteIntent(repost)
                .addAction(new Notification.Action.Builder(null, "💊 약 먹었어요", taken).build())
                .build();
    }

    private Intent alarmScreenIntent() {
        return new Intent(this, AlarmActivity.class)
                .putExtra(AlarmReceiver.EXTRA_DATE, date)
                .putExtra(AlarmReceiver.EXTRA_SLOT, slot)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    /**
     * 휴대폰을 쓰는 중(잠금 해제)에도 알람 화면을 바로 앞에 띄운다.
     * 백그라운드에서 화면을 띄우려면 "다른 앱 위에 표시" 권한이 필요하고, 안드로이드 15+ 는 오버레이 창이
     * 실제로 떠 있어야 허용하므로 1×1 투명 창을 잠깐 붙였다가 뗀다. 권한이 없으면 전체화면 알림이 대신 띄운다.
     */
    private void openAlarmScreen() {
        if (Settings.canDrawOverlays(this)) showTinyOverlay();
        try {
            startActivity(alarmScreenIntent());
        } catch (RuntimeException e) {
            Log.w(TAG, "알람 화면 직접 열기 실패", e);
        }
        handler.removeCallbacks(removeOverlay);
        handler.postDelayed(removeOverlay, 3000);
    }

    private void showTinyOverlay() {
        if (overlay != null) return;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(1, 1,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        View v = new View(this);
        try {
            getSystemService(WindowManager.class).addView(v, lp);
            overlay = v;
        } catch (RuntimeException e) {
            Log.w(TAG, "오버레이 창 추가 실패", e);
        }
    }

    private final Runnable removeOverlay = () -> {
        if (overlay == null) return;
        try {
            getSystemService(WindowManager.class).removeView(overlay);
        } catch (RuntimeException ignored) {
        }
        overlay = null;
    };

    /** 울리는 동안 1분마다, 알람 화면이 앞에 없으면 다시 띄운다(통화 중에는 건너뜀). */
    private final Runnable reopen = new Runnable() {
        @Override
        public void run() {
            int mode = getSystemService(AudioManager.class).getMode();
            boolean inCall = mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION;
            if (!AlarmActivity.visible && !inCall) openAlarmScreen();
            handler.postDelayed(this, REOPEN_MS);
        }
    };

    private void startSound() {
        if (player != null) return;
        AudioManager am = getSystemService(AudioManager.class);
        // 알람 볼륨이 작게 맞춰져 있어도 잘 들리도록 최소 80%로 올린다.
        int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
        int min = (int) Math.ceil(max * 0.8);
        try {
            if (am.getStreamVolume(AudioManager.STREAM_ALARM) < min) {
                am.setStreamVolume(AudioManager.STREAM_ALARM, min, 0);
            }
        } catch (RuntimeException e) {
            // 방해 금지 모드 등에서 볼륨 변경이 거부될 수 있다 — 지금 볼륨으로 울린다.
            Log.w(TAG, "알람 볼륨 변경 실패", e);
        }
        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            mp.setDataSource(this, uri);
            mp.setLooping(true);
            mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            mp.prepare();
            mp.start();
            player = mp;
        } catch (Exception e) {
            Log.e(TAG, "알람음 재생 실패", e);
        }
        if (player == null && uri != null && !uri.equals(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))) {
            // 기본 알람음 파일이 없거나 열리지 않으면 알림음으로라도 울린다.
            try {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                mp.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
                mp.setLooping(true);
                mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
                mp.prepare();
                mp.start();
                player = mp;
            } catch (Exception e) {
                Log.e(TAG, "알림음 재생도 실패", e);
            }
        }
    }

    private void startVibration() {
        if (vibrator != null) return;
        vibrator = getSystemService(Vibrator.class);
        if (vibrator == null || !vibrator.hasVibrator()) return;
        long[] pattern = {0, 800, 600};
        AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
        vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), attrs);
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(reopen);
        handler.removeCallbacks(removeOverlay);
        removeOverlay.run();
        if (player != null) {
            try {
                player.stop();
            } catch (IllegalStateException ignored) {
            }
            player.release();
            player = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
