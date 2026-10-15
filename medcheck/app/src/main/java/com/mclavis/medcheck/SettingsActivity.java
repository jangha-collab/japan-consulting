package com.mclavis.medcheck;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.TimePickerDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.telephony.PhoneNumberUtils;
import android.text.InputType;
import android.util.Log;
import android.widget.Button;
import android.widget.EditText;
import android.widget.GridLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Toast;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** 손주 사진, 알람 시각 2개, 보호자 번호, 호칭, 미복용 알림 시간, 테스트. */
public class SettingsActivity extends Activity {
    private static final int[] MISSED_CHOICES = {0, 10, 20, 30, 60};
    private static final int RC_PHOTO = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setTitle("설정");
        render();
    }

    private void render() {
        Prefs prefs = new Prefs(this);
        LinearLayout root = Ui.column(this);

        Ui.add(root, Ui.text(this, "📷 손주 사진 (홈 화면 맨 위)", 26, Ui.INK, true), 4);
        File[] photos = PhotoStore.list(this);
        if (photos.length > 0) {
            GridLayout grid = new GridLayout(this);
            grid.setColumnCount(3);
            for (File photo : photos) {
                ImageView thumb = new ImageView(this);
                thumb.setScaleType(ImageView.ScaleType.CENTER_CROP);
                thumb.setImageBitmap(PhotoStore.load(photo, 300));
                thumb.setOnClickListener(v -> new AlertDialog.Builder(this)
                        .setMessage("이 사진을 뺄까요?")
                        .setPositiveButton("빼기", (d, w) -> {
                            PhotoStore.remove(photo);
                            render();
                        })
                        .setNegativeButton("취소", null)
                        .show());
                GridLayout.LayoutParams lp = new GridLayout.LayoutParams(
                        GridLayout.spec(GridLayout.UNDEFINED), GridLayout.spec(GridLayout.UNDEFINED, 1f));
                lp.width = 0;
                lp.height = Ui.dp(this, 100);
                lp.setMargins(4, 4, 4, 4);
                grid.addView(thumb, lp);
            }
            Ui.add(root, grid, 4);
            Ui.add(root, Ui.text(this, "사진을 누르면 뺄 수 있어요. 여러 장이면 5초마다 바뀌어요.", 16, Ui.GRAY, false), 4);
        }
        Button addPhoto = Ui.button(this, "＋ 사진 고르기 (여러 장 가능)", Ui.GREEN, 22);
        addPhoto.setOnClickListener(v -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), RC_PHOTO));
        Ui.add(root, addPhoto, 20);

        Ui.add(root, Ui.text(this, "⏰ 알람 시간", 26, Ui.INK, true), 4);
        for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
            int s = slot;
            int minute = prefs.slotMinute(slot);
            Button b = Ui.button(this, (slot + 1) + "번째 알람: " + Messages.slotLabel(minute) + "  (바꾸기)",
                    Ui.BLUE, 22);
            b.setOnClickListener(v -> new TimePickerDialog(this, (tp, h, m) -> {
                prefs.setSlotMinute(s, h * 60 + m);
                AlarmScheduler.scheduleAll(this);
                Toast.makeText(this, Messages.slotLabel(h * 60 + m) + "로 바꿨어요", Toast.LENGTH_SHORT).show();
                render();
            }, minute / 60, minute % 60, false).show());
            Ui.add(root, b, 8);
        }

        Ui.add(root, Ui.text(this, "📱 보호자 번호 (약 드시면 문자가 가요)", 26, Ui.INK, true), 4);
        List<String> guardians = prefs.guardians();
        for (String number : guardians) {
            Button b = Ui.button(this, number + "  ✕ 삭제", Ui.GRAY, 22);
            b.setOnClickListener(v -> new AlertDialog.Builder(this)
                    .setMessage(number + " 번호를 삭제할까요?")
                    .setPositiveButton("삭제", (d, w) -> {
                        guardians.remove(number);
                        prefs.setGuardians(guardians);
                        render();
                    })
                    .setNegativeButton("취소", null)
                    .show());
            Ui.add(root, b, 6);
        }
        EditText input = new EditText(this);
        input.setHint("예: 010-1234-5678");
        input.setInputType(InputType.TYPE_CLASS_PHONE);
        input.setTextSize(24);
        Ui.add(root, input, 4);
        Button add = Ui.button(this, "＋ 보호자 번호 추가", Ui.GREEN, 22);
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
        Ui.add(root, add, 20);

        Ui.add(root, Ui.text(this, "🙋 문자에 쓸 호칭", 26, Ui.INK, true), 4);
        Button name = Ui.button(this, prefs.name() + "  (바꾸기)", Ui.BLUE, 22);
        name.setOnClickListener(v -> {
            EditText e = new EditText(this);
            e.setText(prefs.name());
            e.setTextSize(24);
            new AlertDialog.Builder(this)
                    .setTitle("호칭 (예: 어머니, 엄마)")
                    .setView(e)
                    .setPositiveButton("저장", (d, w) -> {
                        prefs.setName(e.getText().toString());
                        render();
                    })
                    .setNegativeButton("취소", null)
                    .show();
        });
        Ui.add(root, name, 20);

        Ui.add(root, Ui.text(this, "⚠️ 약을 안 드시면 보호자에게 알림", 26, Ui.INK, true), 4);
        int delay = prefs.missedDelayMinutes();
        Button missed = Ui.button(this, (delay == 0 ? "보내지 않음" : "알람 " + delay + "분 후에도 체크가 없으면") + "  (바꾸기)",
                Ui.BLUE, 22);
        missed.setOnClickListener(v -> {
            String[] labels = new String[MISSED_CHOICES.length];
            for (int i = 0; i < labels.length; i++) {
                labels[i] = MISSED_CHOICES[i] == 0 ? "보내지 않음" : MISSED_CHOICES[i] + "분 후";
            }
            new AlertDialog.Builder(this)
                    .setTitle("미복용 알림")
                    .setItems(labels, (d, which) -> {
                        prefs.setMissedDelayMinutes(MISSED_CHOICES[which]);
                        render();
                    })
                    .show();
        });
        Ui.add(root, missed, 20);

        Ui.add(root, Ui.text(this, "🔔 테스트", 26, Ui.INK, true), 4);
        Button testAlarm = Ui.button(this, "10초 뒤 테스트 알람 (화면을 꺼 보세요)", Ui.GRAY, 20);
        testAlarm.setOnClickListener(v -> {
            AlarmScheduler.ringSoon(this, Prefs.TEST_DATE, 0, 10);
            Toast.makeText(this, "10초 뒤에 알람이 울려요", Toast.LENGTH_LONG).show();
        });
        Ui.add(root, testAlarm, 8);
        Button testSms = Ui.button(this, "보호자에게 테스트 문자 보내기", Ui.GRAY, 20);
        testSms.setOnClickListener(v -> {
            int sent = SmsSender.sendToGuardians(this, Messages.test(prefs.name()));
            Toast.makeText(this, sent > 0 ? sent + "명에게 보냈어요"
                    : "보내지 못했어요. 보호자 번호와 문자 권한을 확인해 주세요.", Toast.LENGTH_LONG).show();
        });
        Ui.add(root, testSms, 8);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        setContentView(scroll);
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
        Toast.makeText(this, "사진을 넣고 있어요…", Toast.LENGTH_SHORT).show();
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
                Toast.makeText(this, added > 0 ? "사진 " + added + "장을 넣었어요" : "사진을 넣지 못했어요",
                        Toast.LENGTH_SHORT).show();
                render();
            });
        }).start();
    }
}
