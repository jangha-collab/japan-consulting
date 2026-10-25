package com.mclavis.medcheck;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.TimePickerDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Typeface;
import android.os.Bundle;
import android.provider.Settings;
import android.telephony.PhoneNumberUtils;
import android.text.InputType;
import android.util.Log;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.GridLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** 손주 사진, 알람 시각 2개, 보호자 앱 알림(연결 코드)·문자 번호, 호칭, 미복용 알림 시간, 테스트. */
public class SettingsActivity extends Activity {
    private static final int[] MISSED_CHOICES = {0, 10, 20, 30, 60};
    private static final int RC_PHOTO = 1;
    private static final int RC_SMS = 2;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        render();
    }

    private void render() {
        Prefs prefs = new Prefs(this);
        LinearLayout root = Ui.screen(this, "설정", null, true);

        // 손주 사진
        Ui.add(root, Ui.sectionLabel(this, "홈 화면 사진"), 0);
        LinearLayout photoCard = Ui.card(this);
        File[] photos = PhotoStore.list(this);
        if (photos.length > 0) {
            GridLayout grid = new GridLayout(this);
            grid.setColumnCount(3);
            for (File photo : photos) {
                ImageView thumb = new ImageView(this);
                thumb.setScaleType(ImageView.ScaleType.CENTER_CROP);
                thumb.setImageBitmap(PhotoStore.load(photo, 300));
                thumb.setBackground(Ui.rounded(this, Ui.BG, 0, 10));
                thumb.setClipToOutline(true);
                thumb.setOnClickListener(v -> new AlertDialog.Builder(this)
                        .setMessage("이 사진을 삭제할까요?")
                        .setPositiveButton("삭제", (d, w) -> {
                            PhotoStore.remove(photo);
                            render();
                        })
                        .setNegativeButton("취소", null)
                        .show());
                GridLayout.LayoutParams lp = new GridLayout.LayoutParams(
                        GridLayout.spec(GridLayout.UNDEFINED), GridLayout.spec(GridLayout.UNDEFINED, 1f));
                lp.width = 0;
                lp.height = Ui.dp(this, 96);
                lp.setMargins(4, 4, 4, 4);
                grid.addView(thumb, lp);
            }
            Ui.add(photoCard, grid, 4);
            Ui.add(photoCard, Ui.text(this, "사진을 누르면 삭제할 수 있습니다. 여러 장이면 5초마다 바뀝니다.",
                    15, Ui.MUTED, false), 10);
        } else {
            Ui.add(photoCard, Ui.text(this, "손주 사진을 넣으면 앱을 열 때 맨 위에 보입니다.", 16, Ui.MUTED, false), 10);
        }
        Button addPhoto = Ui.outlineButton(this, "사진 추가 (여러 장 선택 가능)", Ui.PRIMARY, 18);
        addPhoto.setOnClickListener(v -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), RC_PHOTO));
        Ui.add(photoCard, addPhoto, 0);
        Ui.add(root, photoCard, 16);

        // 알람 시간
        Ui.add(root, Ui.sectionLabel(this, "복약 알람 시간"), 0);
        LinearLayout timeCard = Ui.card(this);
        for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
            if (slot > 0) Ui.add(timeCard, Ui.divider(this), 8);
            int s = slot;
            int minute = prefs.slotMinute(slot);
            Button change = Ui.outlineButton(this, "변경", Ui.PRIMARY, 16);
            change.setMinWidth(Ui.dp(this, 88));
            change.setOnClickListener(v -> new TimePickerDialog(this, (tp, h, m) -> {
                if (Schedule.conflicts(prefs.slotMinutes(), s, h * 60 + m)) {
                    Toast.makeText(this, "다른 회차와 같은 시간입니다. 다른 시간을 골라 주세요.", Toast.LENGTH_LONG).show();
                    return;
                }
                prefs.setSlotMinute(s, h * 60 + m);
                AlarmScheduler.scheduleAll(this);
                Toast.makeText(this, Messages.slotLabel(h * 60 + m) + "로 변경했습니다", Toast.LENGTH_SHORT).show();
                render();
            }, minute / 60, minute % 60, false).show());
            Ui.add(timeCard, Ui.row(this, Ui.text(this, (slot + 1) + "회차   " + Messages.slotLabel(minute),
                    21, Ui.INK, true), change), 8);
        }
        Ui.add(root, timeCard, 16);

        // 보호자 앱 알림 (ntfy 푸시)
        String topic = prefs.pushTopic();
        Ui.add(root, Ui.sectionLabel(this, "보호자 앱 알림 (무료 · 권장)"), 0);
        LinearLayout pCard = Ui.card(this);
        Ui.add(pCard, Ui.text(this, "보호자 휴대폰에 무료 'ntfy' 앱을 설치하고 아래 연결 코드를 구독하면 "
                + "복용·미복용 알림을 받습니다. 여러 명이 함께 받을 수 있습니다.", 16, Ui.MUTED, false), 10);
        TextView code = Ui.text(this, topic, 22, Ui.PRIMARY, true);
        code.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        code.setGravity(Gravity.CENTER);
        code.setTextIsSelectable(true);
        code.setBackground(Ui.rounded(this, Ui.PRIMARY_SOFT, 0, 12));
        int cp = Ui.dp(this, 14);
        code.setPadding(cp, cp, cp, cp);
        Ui.add(pCard, code, 10);
        Ui.add(pCard, Ui.text(this, "1. 보호자 폰에서 Play 스토어(아이폰은 앱스토어) → 'ntfy' 설치\n"
                + "2. ntfy 앱의 + 버튼 → 주제 이름에 위 코드 입력 → 구독\n"
                + "3. 아래 '테스트 알림 보내기'로 확인", 16, Ui.INK, false), 12);
        Button share = Ui.button(this, "연결 방법 보호자에게 보내기 (카톡 등)", Ui.PRIMARY, 17);
        share.setOnClickListener(v -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, Messages.connectGuide(prefs.name(), topic)), "연결 방법 보내기")));
        Ui.add(pCard, share, 8);
        Button copy = Ui.outlineButton(this, "연결 코드 복사", Ui.PRIMARY, 17);
        copy.setOnClickListener(v -> {
            getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("연결 코드", topic));
            Toast.makeText(this, "연결 코드를 복사했습니다", Toast.LENGTH_SHORT).show();
        });
        Ui.add(pCard, copy, 8);
        Button testPush = Ui.outlineButton(this, "테스트 알림 보내기", Ui.PRIMARY, 17);
        testPush.setOnClickListener(v -> {
            Toast.makeText(this, "보내는 중…", Toast.LENGTH_SHORT).show();
            new Thread(() -> {
                boolean ok = PushSender.sendBlocking(topic, Messages.titleTest(), Messages.testPush(prefs.name()),
                        Guardians.PRIORITY_DEFAULT);
                runOnUiThread(() -> Toast.makeText(this, ok ? "보냈습니다. 보호자 폰의 ntfy 앱을 확인해 주세요."
                        : "보내지 못했습니다. 인터넷 연결을 확인해 주세요.", Toast.LENGTH_LONG).show());
            }).start();
        });
        Ui.add(pCard, testPush, 0);
        Ui.add(root, pCard, 16);

        // 문자 알림 (선택)
        Ui.add(root, Ui.sectionLabel(this, "문자 알림 (선택)"), 0);
        LinearLayout gCard = Ui.card(this);
        if (!SmsSender.canSend(this)) {
            Ui.add(gCard, Ui.text(this, "문자 권한이 꺼져 있어 문자는 보내지 않습니다. 보호자 앱 알림은 그대로 갑니다.",
                    16, Ui.WARN, false), 8);
            Button allow = Ui.softButton(this, "문자 권한 허용  ›", Ui.WARN, Ui.WARN_SOFT, 17);
            allow.setOnClickListener(v -> requestPermissions(new String[]{Manifest.permission.SEND_SMS}, RC_SMS));
            Ui.add(gCard, allow, 12);
        }
        List<String> guardians = prefs.guardians();
        for (String number : guardians) {
            Button del = Ui.softButton(this, "삭제", Ui.DANGER, Ui.DANGER_SOFT, 15);
            del.setMinWidth(Ui.dp(this, 80));
            del.setOnClickListener(v -> new AlertDialog.Builder(this)
                    .setMessage(number + " 번호를 삭제할까요?")
                    .setPositiveButton("삭제", (d, w) -> {
                        guardians.remove(number);
                        prefs.setGuardians(guardians);
                        render();
                    })
                    .setNegativeButton("취소", null)
                    .show());
            Ui.add(gCard, Ui.row(this, Ui.text(this, number, 20, Ui.INK, false), del), 8);
            Ui.add(gCard, Ui.divider(this), 8);
        }
        EditText input = new EditText(this);
        input.setHint("휴대폰 번호 (예: 010-1234-5678)");
        input.setInputType(InputType.TYPE_CLASS_PHONE);
        input.setTextSize(20);
        input.setTextColor(Ui.INK);
        input.setBackground(Ui.rounded(this, Ui.BG, Ui.BORDER, 12));
        int ip = Ui.dp(this, 14);
        input.setPadding(ip, ip, ip, ip);
        Ui.add(gCard, input, 8);
        Button add = Ui.outlineButton(this, "문자 받을 번호 추가", Ui.PRIMARY, 17);
        add.setOnClickListener(v -> {
            String n = PhoneNumberUtils.normalizeNumber(input.getText().toString());
            if (n.length() < 8) {
                Toast.makeText(this, "전화번호를 정확히 입력해 주세요", Toast.LENGTH_SHORT).show();
                return;
            }
            if (!guardians.contains(n)) guardians.add(n);
            prefs.setGuardians(guardians);
            render();
        });
        Ui.add(gCard, add, 8);
        Button testSms = Ui.outlineButton(this, "테스트 문자 보내기", Ui.PRIMARY, 17);
        testSms.setOnClickListener(v -> {
            int sent = SmsSender.sendToGuardians(this, Messages.test(prefs.name()));
            Toast.makeText(this, sent > 0 ? sent + "명에게 보냈습니다"
                    : "보내지 못했습니다. 번호와 문자 권한을 확인해 주세요.", Toast.LENGTH_LONG).show();
        });
        Ui.add(gCard, testSms, 0);
        Ui.add(root, gCard, 16);

        // 알림 옵션
        Ui.add(root, Ui.sectionLabel(this, "알림 옵션"), 0);
        LinearLayout oCard = Ui.card(this);
        Button name = Ui.outlineButton(this, "변경", Ui.PRIMARY, 16);
        name.setMinWidth(Ui.dp(this, 88));
        name.setOnClickListener(v -> {
            EditText e = new EditText(this);
            e.setText(prefs.name());
            e.setTextSize(22);
            new AlertDialog.Builder(this)
                    .setTitle("알림에 쓸 호칭 (예: 어머니, 엄마)")
                    .setView(e)
                    .setPositiveButton("저장", (d, w) -> {
                        prefs.setName(e.getText().toString());
                        render();
                    })
                    .setNegativeButton("취소", null)
                    .show();
        });
        Ui.add(oCard, Ui.row(this, labeled("알림에 쓸 호칭", prefs.name()), name), 8);
        Ui.add(oCard, Ui.divider(this), 8);
        int delay = prefs.missedDelayMinutes();
        Button missed = Ui.outlineButton(this, "변경", Ui.PRIMARY, 16);
        missed.setMinWidth(Ui.dp(this, 88));
        missed.setOnClickListener(v -> {
            String[] labels = new String[MISSED_CHOICES.length];
            for (int i = 0; i < labels.length; i++) {
                labels[i] = MISSED_CHOICES[i] == 0 ? "보내지 않음" : "알람 " + MISSED_CHOICES[i] + "분 후";
            }
            new AlertDialog.Builder(this)
                    .setTitle("미복용 시 보호자 알림")
                    .setItems(labels, (d, which) -> {
                        prefs.setMissedDelayMinutes(MISSED_CHOICES[which]);
                        render();
                    })
                    .show();
        });
        Ui.add(oCard, Ui.row(this, labeled("미복용 시 보호자 알림",
                delay == 0 ? "보내지 않음" : "알람 " + delay + "분 후"), missed), 0);
        Ui.add(root, oCard, 16);

        // 테스트
        Ui.add(root, Ui.sectionLabel(this, "동작 확인"), 0);
        LinearLayout tCard = Ui.card(this);
        Button testAlarm = Ui.outlineButton(this, "10초 뒤 테스트 알람", Ui.PRIMARY, 18);
        testAlarm.setOnClickListener(v -> {
            if (AlarmService.isRinging(this)) {
                Toast.makeText(this, "지금 알람이 울리는 중입니다. 먼저 약 먹었어요를 눌러 주세요.", Toast.LENGTH_LONG).show();
                return;
            }
            AlarmScheduler.ringSoon(this, Prefs.TEST_DATE, 0, 10);
            Toast.makeText(this, "10초 뒤에 알람이 울립니다. 화면을 꺼 보세요.", Toast.LENGTH_LONG).show();
        });
        Ui.add(tCard, testAlarm, 0);
        Ui.add(root, tCard, 0);
    }

    private LinearLayout labeled(String label, String value) {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.addView(Ui.text(this, label, 15, Ui.MUTED, false));
        l.addView(Ui.text(this, value, 20, Ui.INK, true));
        return l;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != RC_SMS) return;
        if (!SmsSender.canSend(this)) {
            // 스토어 밖에서 설치한 앱은 문자 권한이 "제한된 설정"으로 막혀 있어 직접 풀어야 한다.
            new AlertDialog.Builder(this)
                    .setTitle("문자 권한이 막혀 있습니다")
                    .setMessage("휴대폰 보안 설정 때문에 문자 권한이 막혔습니다.\n\n"
                            + "1. 아래 '앱 정보 열기'\n"
                            + "2. 오른쪽 위 ⋮ → '제한된 설정 허용'\n"
                            + "3. 권한 → SMS → 허용\n\n"
                            + "메뉴가 없다면 문자 없이 보호자 앱 알림만 써도 됩니다.")
                    .setPositiveButton("앱 정보 열기", (d, w) -> startActivity(
                            new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName()))))
                    .setNegativeButton("닫기", null)
                    .show();
        }
        render();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != RC_PHOTO || resultCode != RESULT_OK || data == null) return;
        List<Uri> uris = new ArrayList<>();
        if (data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount(); i++) uris.add(data.getClipData().getItemAt(i).getUri());
        } else if (data.getData() != null) {
            uris.add(data.getData());
        }
        Toast.makeText(this, "사진을 넣고 있습니다…", Toast.LENGTH_SHORT).show();
        // 큰 사진을 줄이는 데 시간이 걸리므로 화면을 멈추지 않게 따로 처리한다.
        new Thread(() -> {
            int ok = 0;
            for (Uri uri : uris) {
                try {
                    PhotoStore.add(this, uri);
                    ok++;
                } catch (IOException | RuntimeException e) {
                    Log.w("MedCheckPhoto", "사진 추가 실패", e);
                }
            }
            int added = ok;
            runOnUiThread(() -> {
                Toast.makeText(this, added > 0 ? "사진 " + added + "장을 넣었습니다" : "사진을 넣지 못했습니다",
                        Toast.LENGTH_SHORT).show();
                if (isFinishing() || isDestroyed()) return;
                render();
            });
        }).start();
    }
}
