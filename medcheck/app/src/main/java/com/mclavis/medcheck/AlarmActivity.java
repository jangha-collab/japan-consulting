package com.mclavis.medcheck;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** 잠금화면 위에 뜨는 전체화면 알람. 버튼 하나: "약 먹었어요". */
public class AlarmActivity extends Activity {
    private String date;
    private int slot;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        load(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        load(intent);
    }

    private void load(Intent intent) {
        Prefs prefs = new Prefs(this);
        date = intent.getStringExtra(AlarmReceiver.EXTRA_DATE);
        slot = intent.getIntExtra(AlarmReceiver.EXTRA_SLOT, 0);
        if (date == null && prefs.isRinging()) {
            date = prefs.ringingDate();
            slot = prefs.ringingSlot();
        }
        if (date == null) {
            finish();
            return;
        }
        boolean test = Prefs.TEST_DATE.equals(date);

        LinearLayout root = Ui.column(this);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.rgb(0xFF, 0xF8, 0xE1));

        TextView pill = Ui.text(this, "💊", 96, Ui.INK, false);
        pill.setGravity(Gravity.CENTER);
        Ui.add(root, pill, 8);
        TextView title = Ui.text(this,
                test ? "테스트 알람이에요" : Messages.slotLabel(prefs.slotMinute(slot)) + "\n약 드실 시간이에요",
                36, Ui.INK, true);
        title.setGravity(Gravity.CENTER);
        Ui.add(root, title, 12);
        TextView hint = Ui.text(this, "약을 드신 뒤\n아래 버튼을 눌러 주세요", 26, Ui.GRAY, false);
        hint.setGravity(Gravity.CENTER);
        Ui.add(root, hint, 32);

        Button taken = Ui.button(this, "약 먹었어요", Ui.GREEN, 40);
        taken.setMinHeight(Ui.dp(this, 160));
        taken.setOnClickListener(v -> onTaken(test));
        Ui.add(root, taken, 0);

        setContentView(root);
    }

    private void onTaken(boolean test) {
        int sent = Doses.markTaken(this, date, slot);
        String msg;
        if (test) {
            msg = "테스트 완료!\n알람이 꺼졌어요.";
        } else if (sent > 0) {
            msg = "잘하셨어요! 👏\n보호자에게 알렸어요.";
        } else {
            msg = "잘하셨어요! 👏";
        }
        LinearLayout root = Ui.column(this);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.rgb(0xE8, 0xF5, 0xE9));
        TextView t = Ui.text(this, msg, 36, Ui.GREEN, true);
        t.setGravity(Gravity.CENTER);
        Ui.add(root, t, 0);
        setContentView(root);
        new Handler(Looper.getMainLooper()).postDelayed(this::finish, 3000);
    }
}
