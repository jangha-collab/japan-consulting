package com.mclavis.medcheck;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.io.File;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/** 홈: 오늘 복용 상태, 다음 알람, 권한 점검, 설정·기록으로 이동. */
public class MainActivity extends Activity {
    private static final int RC_PERMS = 1;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ImageView photoView;
    private int photoIndex;

    @Override
    protected void onResume() {
        super.onResume();
        AlarmScheduler.scheduleAll(this);
        render();
    }

    private void render() {
        Prefs prefs = new Prefs(this);
        DoseLog log = new DoseLog(this);
        String today = Schedule.dateKey(LocalDate.now());
        int nowMin = LocalTime.now().getHour() * 60 + LocalTime.now().getMinute();

        LinearLayout root = Ui.column(this);
        addPhoto(root);
        Ui.add(root, Ui.text(this, "💊 약 먹었어요", 32, Ui.INK, true), 12);

        if (prefs.isRinging()) {
            String date = prefs.ringingDate();
            int slot = prefs.ringingSlot();
            Button b = Ui.button(this, "⏰ 지금 약 드실 시간!\n드셨으면 눌러 주세요", Ui.RED, 28);
            b.setOnClickListener(v -> {
                Doses.markTaken(this, date, slot);
                Toast.makeText(this, "잘하셨어요! 알람을 껐어요.", Toast.LENGTH_LONG).show();
                render();
            });
            Ui.add(root, b, 20);
        }

        Ui.add(root, Ui.text(this, "오늘 (" + LocalDate.now().getMonthValue() + "월 "
                + LocalDate.now().getDayOfMonth() + "일)", 24, Ui.GRAY, true), 4);
        for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
            int minute = prefs.slotMinute(slot);
            String label = Messages.slotLabel(minute);
            String status;
            int color;
            if (log.isTaken(today, slot)) {
                LocalDateTime at = LocalDateTime.ofInstant(Instant.ofEpochMilli(log.takenAt(today, slot)),
                        ZoneId.systemDefault());
                status = "✅ " + label + " — " + Messages.clock(at.getHour(), at.getMinute()) + "에 드심";
                color = Ui.GREEN;
            } else if (minute <= nowMin) {
                status = "❌ " + label + " — 아직 안 드심";
                color = Ui.RED;
            } else {
                status = "⏰ " + label + " — 알람 예정";
                color = Ui.INK;
            }
            Ui.add(root, Ui.text(this, status, 26, color, true), 2);
            if (!log.isTaken(today, slot) && !(prefs.isRinging() && today.equals(prefs.ringingDate())
                    && slot == prefs.ringingSlot())) {
                int s = slot;
                Button early = Ui.button(this, label + " 약 미리 체크", Ui.GRAY, 18);
                early.setOnClickListener(v -> new AlertDialog.Builder(this)
                        .setMessage(label + " 약을 벌써 드셨나요?\n체크하면 이번 알람은 울리지 않아요.")
                        .setPositiveButton("네, 먹었어요", (d, w) -> {
                            Doses.markTakenToday(this, s);
                            render();
                        })
                        .setNegativeButton("아니요", null)
                        .show());
                Ui.add(root, early, 10);
            }
        }

        LocalDateTime next = LocalDateTime.ofInstant(Instant.ofEpochMilli(AlarmScheduler.nextAlarmMillis(this)),
                ZoneId.systemDefault());
        Ui.add(root, Ui.text(this, "다음 알람: " + (next.toLocalDate().equals(LocalDate.now()) ? "오늘 " : "내일 ")
                + Messages.clock(next.getHour(), next.getMinute()), 22, Ui.BLUE, false), 20);

        List<String> guardians = prefs.guardians();
        Ui.add(root, Ui.text(this, guardians.isEmpty()
                ? "⚠️ 보호자 번호가 없어요. 설정에서 등록해 주세요."
                : "보호자 알림: " + String.join(", ", guardians), 20,
                guardians.isEmpty() ? Ui.RED : Ui.GRAY, false), 16);

        List<String[]> problems = permissionProblems();
        if (!problems.isEmpty()) {
            Ui.add(root, Ui.text(this, "⚠️ 알람이 제대로 울리려면 아래를 눌러 허용해 주세요", 20, Ui.RED, true), 6);
            for (String[] p : problems) {
                Button b = Ui.button(this, p[0], Ui.RED, 20);
                b.setOnClickListener(v -> fixPermission(p[1]));
                Ui.add(root, b, 8);
            }
        } else {
            Ui.add(root, Ui.text(this, "✅ 알람 권한이 모두 켜져 있어요", 20, Ui.GREEN, false), 8);
        }

        Button history = Ui.button(this, "📅 복용 기록 보기", Ui.BLUE, 24);
        history.setOnClickListener(v -> startActivity(new Intent(this, HistoryActivity.class)));
        Ui.add(root, history, 10);
        Button settings = Ui.button(this, "⚙️ 설정 (시간·보호자)", Ui.GRAY, 24);
        settings.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
        Ui.add(root, settings, 10);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        setContentView(scroll);
    }

    /** 맨 위 손주 사진. 여러 장이면 5초마다 바뀌고, 누르면 다음 사진. */
    private void addPhoto(LinearLayout root) {
        handler.removeCallbacks(nextPhoto);
        File[] photos = PhotoStore.list(this);
        if (photos.length == 0) {
            Button add = Ui.button(this, "📷 손주 사진을 넣어 보세요", Ui.GRAY, 20);
            add.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
            Ui.add(root, add, 16);
            photoView = null;
            return;
        }
        photoView = new ImageView(this);
        photoView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.rgb(0xEE, 0xEE, 0xEE));
        bg.setCornerRadius(Ui.dp(this, 20));
        photoView.setBackground(bg);
        photoView.setClipToOutline(true);
        photoView.setOnClickListener(v -> {
            handler.removeCallbacks(nextPhoto);
            nextPhoto.run();
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, getResources().getDisplayMetrics().heightPixels * 45 / 100);
        lp.bottomMargin = Ui.dp(this, 16);
        root.addView(photoView, lp);
        photoIndex = photoIndex % photos.length;
        showPhoto(photos);
    }

    private void showPhoto(File[] photos) {
        if (photoView == null || photos.length == 0) return;
        photoView.setImageBitmap(PhotoStore.load(photos[photoIndex % photos.length], 1200));
        if (photos.length > 1) handler.postDelayed(nextPhoto, 5000);
    }

    private final Runnable nextPhoto = () -> {
        File[] photos = PhotoStore.list(this);
        if (photos.length == 0) return;
        photoIndex = (photoIndex + 1) % photos.length;
        showPhoto(photos);
    };

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(nextPhoto);
    }

    /** [버튼 문구, 종류] 목록. */
    private List<String[]> permissionProblems() {
        List<String[]> r = new ArrayList<>();
        if (!SmsSender.canSend(this)) r.add(new String[]{"문자 보내기 허용", "sms"});
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            r.add(new String[]{"알림 허용", "notify"});
        }
        if (!AlarmScheduler.canScheduleExact(this)) r.add(new String[]{"정확한 시간 알람 허용", "exact"});
        if (Build.VERSION.SDK_INT >= 34 && !getSystemService(NotificationManager.class).canUseFullScreenIntent()) {
            r.add(new String[]{"잠금화면 전체 알람 허용", "fullscreen"});
        }
        if (!getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) {
            r.add(new String[]{"배터리 절약에서 제외", "battery"});
        }
        return r;
    }

    private void fixPermission(String kind) {
        Uri pkg = Uri.parse("package:" + getPackageName());
        try {
            switch (kind) {
                case "sms":
                    requestPermissions(new String[]{Manifest.permission.SEND_SMS}, RC_PERMS);
                    break;
                case "notify":
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, RC_PERMS);
                    break;
                case "exact":
                    startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg));
                    break;
                case "fullscreen":
                    startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg));
                    break;
                case "battery":
                    startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg));
                    break;
                default:
                    break;
            }
        } catch (RuntimeException e) {
            // 일부 기기에 해당 설정 화면이 없으면 앱 정보 화면을 연다.
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg));
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        boolean denied = false;
        for (int g : grantResults) denied |= g != PackageManager.PERMISSION_GRANTED;
        if (denied) {
            Toast.makeText(this, "거부되었어요. 앱 정보 > 권한에서 직접 허용해 주세요.", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName())));
        }
        render();
    }
}
