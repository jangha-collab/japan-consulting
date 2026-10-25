package com.mclavis.medcheck;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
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

/** 홈: 손주 사진, 오늘 복약 현황, 다음 알람, 권한 점검, 설정·기록으로 이동. */
public class MainActivity extends Activity {
    private static final int RC_PERMS = 1;
    private static final String[] WEEK = {"월", "화", "수", "목", "금", "토", "일"};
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
        LocalDate todayDate = LocalDate.now();
        String today = Schedule.dateKey(todayDate);
        int nowMin = LocalTime.now().getHour() * 60 + LocalTime.now().getMinute();

        LinearLayout root = Ui.screen(this, "약 먹었어요", prefs.name() + " 복약 관리", false);
        addPhoto(root);
        addCrashCard(root);

        if (prefs.isRinging()) {
            String date = prefs.ringingDate();
            int slot = prefs.ringingSlot();
            LinearLayout alert = Ui.card(this);
            alert.setBackground(Ui.rounded(this, Ui.DANGER_SOFT, 0, 16));
            Ui.add(alert, Ui.text(this, "지금 약 드실 시간입니다", 22, Ui.DANGER, true), 10);
            Button b = Ui.button(this, "약 먹었어요", Ui.SUCCESS, 26);
            b.setMinHeight(Ui.dp(this, 72));
            b.setOnClickListener(v -> {
                Doses.markTaken(this, date, slot);
                Toast.makeText(this, "복용이 기록되었습니다.", Toast.LENGTH_LONG).show();
                render();
            });
            Ui.add(alert, b, 0);
            Ui.add(root, alert, 16);
        }

        // 오늘 복약 현황
        Ui.add(root, Ui.sectionLabel(this, "오늘의 복약  ·  " + todayDate.getMonthValue() + "월 "
                + todayDate.getDayOfMonth() + "일 (" + WEEK[todayDate.getDayOfWeek().getValue() - 1] + ")"), 0);
        LinearLayout todayCard = Ui.card(this);
        for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
            if (slot > 0) Ui.add(todayCard, Ui.divider(this), 12);
            int minute = prefs.slotMinute(slot);
            String label = Messages.slotLabel(minute);
            TextView badge;
            if (log.isTaken(today, slot)) {
                LocalDateTime at = LocalDateTime.ofInstant(Instant.ofEpochMilli(log.takenAt(today, slot)),
                        ZoneId.systemDefault());
                badge = Ui.badge(this, "복용 완료 " + Messages.clock(at.getHour(), at.getMinute()),
                        Ui.SUCCESS, Ui.SUCCESS_SOFT);
            } else if (minute <= nowMin) {
                badge = Ui.badge(this, "미복용", Ui.DANGER, Ui.DANGER_SOFT);
            } else {
                badge = Ui.badge(this, "예정", Ui.PRIMARY, Ui.PRIMARY_SOFT);
            }
            Ui.add(todayCard, Ui.row(this, Ui.text(this, label, 22, Ui.INK, true), badge), 8);
            boolean ringingThis = prefs.isRinging() && today.equals(prefs.ringingDate()) && slot == prefs.ringingSlot();
            if (!log.isTaken(today, slot) && !ringingThis) {
                int s = slot;
                Button early = Ui.outlineButton(this, "이미 복용했어요", Ui.PRIMARY, 17);
                early.setOnClickListener(v -> new AlertDialog.Builder(this)
                        .setMessage(label + " 약을 이미 드셨나요?\n기록하면 이번 알람은 울리지 않습니다.")
                        .setPositiveButton("네, 복용했어요", (d, w) -> {
                            Doses.markTakenToday(this, s);
                            render();
                        })
                        .setNegativeButton("아니요", null)
                        .show());
                Ui.add(todayCard, early, 12);
            }
        }
        LocalDateTime next = LocalDateTime.ofInstant(Instant.ofEpochMilli(AlarmScheduler.nextAlarmMillis(this)),
                ZoneId.systemDefault());
        Ui.add(todayCard, Ui.divider(this), 10);
        Ui.add(todayCard, Ui.text(this, "다음 알람  " + (next.toLocalDate().equals(todayDate) ? "오늘 " : "내일 ")
                + Messages.clock(next.getHour(), next.getMinute()), 17, Ui.MUTED, false), 0);
        Ui.add(root, todayCard, 16);

        // 보호자 알림
        List<String> guardians = prefs.guardians();
        Ui.add(root, Ui.sectionLabel(this, "보호자 알림"), 0);
        LinearLayout gCard = Ui.card(this);
        Ui.add(gCard, Ui.row(this, Ui.text(this, "보호자 앱 알림", 18, Ui.INK, true),
                Ui.badge(this, "사용 중", Ui.SUCCESS, Ui.SUCCESS_SOFT)), 2);
        Ui.add(gCard, Ui.text(this, "연결 코드  " + prefs.pushTopic(), 15, Ui.MUTED, false), 8);
        Ui.add(gCard, Ui.divider(this), 8);
        TextView smsBadge = guardians.isEmpty()
                ? Ui.badge(this, "번호 없음", Ui.MUTED, Ui.BG)
                : SmsSender.canSend(this)
                        ? Ui.badge(this, "사용 중", Ui.SUCCESS, Ui.SUCCESS_SOFT)
                        : Ui.badge(this, "권한 꺼짐", Ui.WARN, Ui.WARN_SOFT);
        Ui.add(gCard, Ui.row(this, Ui.text(this, "문자 알림 (선택)", 18, Ui.INK, true), smsBadge), 2);
        if (!guardians.isEmpty()) {
            Ui.add(gCard, Ui.text(this, String.join(", ", guardians), 15, Ui.MUTED, false), 0);
        }
        Ui.add(root, gCard, 16);

        // 권한 점검
        List<String[]> problems = permissionProblems();
        Ui.add(root, Ui.sectionLabel(this, "알람 설정 점검"), 0);
        LinearLayout pCard = Ui.card(this);
        if (problems.isEmpty()) {
            Ui.add(pCard, Ui.row(this, Ui.text(this, "알람이 정상적으로 울립니다", 17, Ui.INK, false),
                    Ui.badge(this, "정상", Ui.SUCCESS, Ui.SUCCESS_SOFT)), 0);
        } else {
            Ui.add(pCard, Ui.text(this, "아래 항목을 눌러 허용해 주세요.", 17, Ui.WARN, true), 8);
            for (String[] p : problems) {
                Button b = Ui.softButton(this, p[0] + "  ›", Ui.WARN, Ui.WARN_SOFT, 18);
                b.setOnClickListener(v -> fixPermission(p[1]));
                Ui.add(pCard, b, 8);
            }
        }
        Ui.add(root, pCard, 20);

        Button history = Ui.button(this, "복약 기록 보기", Ui.PRIMARY, 20);
        history.setOnClickListener(v -> startActivity(new Intent(this, HistoryActivity.class)));
        Ui.add(root, history, 10);
        Button settings = Ui.outlineButton(this, "설정 (사진 · 알람 시간 · 보호자)", Ui.PRIMARY, 18);
        settings.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
        Ui.add(root, settings, 0);
    }

    /** 지난번에 앱이 갑자기 종료됐다면 오류 내용을 보여 주고 개발자에게 보낼 수 있게 한다. */
    private void addCrashCard(LinearLayout root) {
        String crash = CrashLog.read(this);
        if (crash == null) return;
        LinearLayout card = Ui.card(this);
        card.setBackground(Ui.rounded(this, Ui.WARN_SOFT, 0, 16));
        Ui.add(card, Ui.text(this, "지난번 앱 오류가 기록되었습니다", 18, Ui.WARN, true), 4);
        Ui.add(card, Ui.text(this, "아래 버튼으로 오류 내용을 보내 주시면 고칠 수 있습니다.", 15, Ui.INK, false), 10);
        Button send = Ui.button(this, "오류 내용 보내기", Ui.PRIMARY, 17);
        send.setOnClickListener(v -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, crash), "오류 내용 보내기")));
        Ui.add(card, send, 8);
        Button clear = Ui.outlineButton(this, "지우기", Ui.MUTED, 16);
        clear.setOnClickListener(v -> {
            CrashLog.clear(this);
            render();
        });
        Ui.add(card, clear, 0);
        Ui.add(root, card, 16);
    }

    /** 맨 위 손주 사진. 잘리지 않게 사진 전체를 보여 준다. 여러 장이면 5초마다 바뀌고, 누르면 다음 사진. */
    private void addPhoto(LinearLayout root) {
        handler.removeCallbacks(nextPhoto);
        File[] photos = PhotoStore.list(this);
        if (photos.length == 0) {
            Button add = Ui.outlineButton(this, "손주 사진 넣기", Ui.PRIMARY, 18);
            add.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
            Ui.add(root, add, 16);
            photoView = null;
            return;
        }
        LinearLayout frame = new LinearLayout(this);
        frame.setGravity(Gravity.CENTER);
        frame.setBackground(Ui.rounded(this, Ui.SURFACE, Ui.BORDER, 16));
        int pad = Ui.dp(this, 6);
        frame.setPadding(pad, pad, pad, pad);
        photoView = new ImageView(this);
        // FIT_CENTER: 사진을 자르지 않고 틀 안에 전부 보여 준다(남는 곳은 흰 여백).
        photoView.setScaleType(ImageView.ScaleType.FIT_CENTER);
        photoView.setOnClickListener(v -> {
            handler.removeCallbacks(nextPhoto);
            nextPhoto.run();
        });
        int screenW = getResources().getDisplayMetrics().widthPixels;
        int screenH = getResources().getDisplayMetrics().heightPixels;
        // 4:3 틀(일반 휴대폰 사진 비율), 단 화면 높이의 45%를 넘지 않게
        int h = Math.min(screenW * 3 / 4, screenH * 45 / 100);
        frame.addView(photoView, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, h));
        Ui.add(root, frame, 16);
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
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            r.add(new String[]{"알림 허용", "notify"});
        }
        if (!AlarmScheduler.canScheduleExact(this)) r.add(new String[]{"정확한 시간 알람 허용", "exact"});
        if (Build.VERSION.SDK_INT >= 34 && !getSystemService(NotificationManager.class).canUseFullScreenIntent()) {
            r.add(new String[]{"잠금화면 전체 알람 허용", "fullscreen"});
        }
        if (!Settings.canDrawOverlays(this)) r.add(new String[]{"알람 화면 바로 띄우기 허용", "overlay"});
        if (!getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) {
            r.add(new String[]{"배터리 절약에서 제외", "battery"});
        }
        return r;
    }

    private void fixPermission(String kind) {
        Uri pkg = Uri.parse("package:" + getPackageName());
        try {
            switch (kind) {
                case "notify":
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, RC_PERMS);
                    break;
                case "exact":
                    startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg));
                    break;
                case "fullscreen":
                    startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg));
                    break;
                case "overlay":
                    startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg));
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
            Toast.makeText(this, "거부되었습니다. 앱 정보 > 권한에서 직접 허용해 주세요.", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName())));
        }
        render();
    }
}
