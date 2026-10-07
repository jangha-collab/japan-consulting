package com.mclavis.carecam;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.camera.core.CameraSelector;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.video.FileOutputOptions;
import androidx.camera.video.PendingRecording;
import androidx.camera.video.Quality;
import androidx.camera.video.QualitySelector;
import androidx.camera.video.FallbackStrategy;
import androidx.camera.video.Recorder;
import androidx.camera.video.Recording;
import androidx.camera.video.VideoCapture;
import androidx.camera.video.VideoRecordEvent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import androidx.lifecycle.LifecycleService;

import com.google.common.util.concurrent.ListenableFuture;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * 화면이 꺼져도 계속 녹화하는 포그라운드 서비스.
 * - CameraX 로 후면 카메라 영상을 segmentMinutes 단위 mp4 로 저장한다.
 * - 1초마다 가속도 요약을 같은 이름의 .motion.jsonl 에 기록한다.
 * - 각 영상 옆에 .json 메타데이터(시작·종료 시각, 크기, 완료 여부)를 둔다.
 * 모든 파일은 앱 전용 폴더(files/recordings)에만 저장되고 외부로 전송하지 않는다.
 */
public class RecordingService extends LifecycleService implements SensorEventListener {
    static final String ACTION_START = "com.mclavis.carecam.START";
    static final String ACTION_STOP = "com.mclavis.carecam.STOP";
    static final String EXTRA_SESSION_ID = "sessionId";
    static final String EXTRA_QUALITY = "quality";
    static final String EXTRA_AUDIO = "audio";
    static final String EXTRA_SEGMENT_MINUTES = "segmentMinutes";

    private static final String TAG = "CareCamRecorder";
    private static final String CHANNEL_ID = "recording";
    private static final int NOTIFICATION_ID = 1001;

    /** 플러그인이 상태를 조회하는 값 */
    static volatile boolean recording = false;
    static volatile String currentSessionId = null;
    static volatile long startedAt = 0;
    static volatile String lastError = null;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final MotionSummarizer motion = new MotionSummarizer();
    private ProcessCameraProvider cameraProvider;
    private VideoCapture<Recorder> videoCapture;
    private Recording activeRecording;
    private File activeVideo;
    private File activeMotion;
    private long segmentStart;
    private long segmentMs = 5 * 60_000L;
    private boolean withAudio = true;
    private boolean stopping = false;
    private SensorManager sensorManager;
    private PowerManager.WakeLock wakeLock;

    static File recordingsDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "recordings");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return dir;
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        super.onStartCommand(intent, flags, startId);
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopAll();
            return START_NOT_STICKY;
        }
        if (ACTION_START.equals(action) && !recording) {
            currentSessionId = intent.getStringExtra(EXTRA_SESSION_ID);
            if (currentSessionId == null) currentSessionId = "s_" + System.currentTimeMillis();
            withAudio = intent.getBooleanExtra(EXTRA_AUDIO, true)
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            segmentMs = Math.max(1, intent.getIntExtra(EXTRA_SEGMENT_MINUTES, 5)) * 60_000L;
            boolean high = "high".equals(intent.getStringExtra(EXTRA_QUALITY));
            startInForeground();
            startedAt = System.currentTimeMillis();
            recording = true;
            lastError = null;
            acquireWakeLock();
            startSensors();
            bindCamera(high);
        }
        return START_NOT_STICKY;
    }

    private void startInForeground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "근무 녹화", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("케어캠이 녹화 중일 때 표시됩니다");
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, RecordingService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.presence_video_online)
                .setContentTitle("케어캠 녹화 중")
                .setContentText("화면을 꺼도 녹화가 계속됩니다. 앱에서 근무 종료를 눌러 마치세요.")
                .setOngoing(true)
                .setContentIntent(openPi)
                .addAction(0, "근무 종료", stopPi)
                .build();
        int type = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            type = ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
            if (withAudio) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, n, type);
    }

    @SuppressLint("WakelockTimeout")
    private void acquireWakeLock() {
        PowerManager pm = getSystemService(PowerManager.class);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "carecam:recording");
        wakeLock.acquire();
    }

    private void startSensors() {
        sensorManager = getSystemService(SensorManager.class);
        Sensor accel = sensorManager != null ? sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) : null;
        if (accel != null) sensorManager.registerListener(this, accel, SensorManager.SENSOR_DELAY_GAME);
        handler.postDelayed(motionTick, 1000);
    }

    private final Runnable motionTick = new Runnable() {
        @Override
        public void run() {
            if (!recording) return;
            try {
                JSONObject o = motion.takeSecond(System.currentTimeMillis() - 1000);
                File f = activeMotion;
                if (o != null && f != null) {
                    try (Writer w = new OutputStreamWriter(new FileOutputStream(f, true), StandardCharsets.UTF_8)) {
                        w.write(o.toString());
                        w.write('\n');
                    }
                }
            } catch (Exception e) {
                Log.w(TAG, "motion write failed", e);
            }
            handler.postDelayed(this, 1000);
        }
    };

    @Override
    public void onSensorChanged(SensorEvent event) {
        motion.add(event.values[0], event.values[1], event.values[2]);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private void bindCamera(boolean high) {
        ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            try {
                cameraProvider = future.get();
                QualitySelector qs = QualitySelector.from(
                        high ? Quality.HD : Quality.SD,
                        FallbackStrategy.lowerQualityOrHigherThan(Quality.SD));
                Recorder recorder = new Recorder.Builder()
                        .setQualitySelector(qs)
                        .setTargetVideoEncodingBitRate(high ? 1_200_000 : 500_000)
                        .build();
                videoCapture = VideoCapture.withOutput(recorder);
                cameraProvider.unbindAll();
                cameraProvider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, videoCapture);
                startSegment();
            } catch (Exception e) {
                Log.e(TAG, "camera bind failed", e);
                lastError = "카메라를 시작하지 못했습니다: " + e.getMessage();
                stopAll();
            }
        }, ContextCompat.getMainExecutor(this));
    }

    @SuppressLint("MissingPermission")
    private void startSegment() {
        if (!recording || stopping || videoCapture == null) return;
        File dir = new File(recordingsDir(this), currentSessionId);
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        segmentStart = System.currentTimeMillis();
        String id = "n_" + Long.toString(segmentStart, 36) + "_" + UUID.randomUUID().toString().substring(0, 6);
        activeVideo = new File(dir, id + ".mp4");
        activeMotion = new File(dir, id + ".motion.jsonl");
        writeMeta(activeVideo, id, segmentStart, segmentStart, false);

        PendingRecording pending = videoCapture.getOutput()
                .prepareRecording(this, new FileOutputOptions.Builder(activeVideo).build());
        if (withAudio) pending = pending.withAudioEnabled();
        final File video = activeVideo;
        final String segId = id;
        final long start = segmentStart;
        activeRecording = pending.start(ContextCompat.getMainExecutor(this), event -> {
            if (event instanceof VideoRecordEvent.Finalize) {
                VideoRecordEvent.Finalize fin = (VideoRecordEvent.Finalize) event;
                if (fin.hasError() && fin.getError() != VideoRecordEvent.Finalize.ERROR_SOURCE_INACTIVE) {
                    Log.w(TAG, "segment finalize error " + fin.getError(), fin.getCause());
                }
                writeMeta(video, segId, start, System.currentTimeMillis(), video.length() > 0);
                if (stopping) finishStop();
                else startSegment();
            }
        });
        handler.removeCallbacks(rotate);
        handler.postDelayed(rotate, segmentMs);
    }

    /** 현재 파일을 닫으면 Finalize 이벤트에서 다음 파일을 시작한다. */
    private final Runnable rotate = () -> {
        if (activeRecording != null) activeRecording.stop();
    };

    private void writeMeta(File video, String id, long start, long end, boolean finalized) {
        try {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("sessionId", currentSessionId);
            o.put("start", start);
            o.put("end", end);
            o.put("size", video.length());
            o.put("finalized", finalized);
            o.put("mime", "video/mp4");
            File meta = new File(video.getParentFile(), id + ".json");
            try (FileOutputStream out = new FileOutputStream(meta)) {
                out.write(o.toString().getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception e) {
            Log.w(TAG, "meta write failed", e);
        }
    }

    private void stopAll() {
        if (stopping) return;
        stopping = true;
        handler.removeCallbacks(rotate);
        if (activeRecording != null) {
            activeRecording.stop(); // Finalize 이벤트에서 finishStop() 호출
            handler.postDelayed(this::finishStop, 5000); // 이벤트가 오지 않을 때를 대비
        } else {
            finishStop();
        }
    }

    private void finishStop() {
        if (!recording && !stopping) return;
        recording = false;
        handler.removeCallbacksAndMessages(null);
        activeRecording = null;
        if (sensorManager != null) sensorManager.unregisterListener(this);
        if (cameraProvider != null) cameraProvider.unbindAll();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
        stopping = false;
    }

    @Override
    public void onDestroy() {
        if (recording) {
            recording = false;
            if (activeRecording != null) activeRecording.stop();
            if (sensorManager != null) sensorManager.unregisterListener(this);
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        }
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Nullable
    @Override
    public android.os.IBinder onBind(@NonNull Intent intent) {
        super.onBind(intent);
        return null;
    }
}
