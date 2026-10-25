package com.mclavis.medcheck;

import android.app.Activity;
import android.content.Intent;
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
    /** 알람 화면이 지금 앞에 보이는지 — AlarmService 가 1분마다 다시 띄울지 판단할 때 쓴다. */
    static volatile boolean visible;
    private String date;
    private int slot;
    /** "복용이 기록되었습니다" 완료 화면을 보여 주는 중인지. */
    private boolean done;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable close = this::finish;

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
    protected void onResume() {
        super.onResume();
        visible = true;
        closeIfStopped();
    }

    /** 알림창을 내렸다 올리면 화면이 멈추지 않고 포커스만 바뀌므로 여기서도 확인한다. */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) closeIfStopped();
    }

    /** 알림창 버튼·홈 화면에서 이미 체크해 알람이 꺼졌다면 이 화면도 닫는다. */
    private void closeIfStopped() {
        if (!done && !isFinishing() && !new Prefs(this).isRinging()) finish();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(close);
        super.onDestroy();
    }

    @Override
    protected void onPause() {
        super.onPause();
        visible = false;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        load(intent);
    }

    private LinearLayout page() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Ui.BG);
        Ui.applySystemBars(getWindow(), root, true);
        return root;
    }

    private void load(Intent intent) {
        Prefs prefs = new Prefs(this);
        // 완료 화면 중에 새 알람이 오면(singleTask 재사용) 완료 상태와 닫기 예약을 지운다.
        done = false;
        handler.removeCallbacks(close);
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

        LinearLayout root = page();
        LinearLayout card = Ui.card(this);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        int pad = Ui.dp(this, 24);
        card.setPadding(pad, Ui.dp(this, 32), pad, pad);

        LinearLayout.LayoutParams logoLp = new LinearLayout.LayoutParams(Ui.dp(this, 96), Ui.dp(this, 96));
        logoLp.bottomMargin = Ui.dp(this, 20);
        card.addView(Ui.logo(this, 96), logoLp);

        TextView label = Ui.badge(this, test ? "테스트 알람" : "복약 알림", Ui.PRIMARY, Ui.PRIMARY_SOFT);
        LinearLayout.LayoutParams badgeLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        badgeLp.bottomMargin = Ui.dp(this, 12);
        card.addView(label, badgeLp);

        TextView title = Ui.text(this, test ? "알람이 잘 울립니다" : Messages.slotLabel(prefs.slotMinute(slot)) + "\n약 드실 시간입니다",
                32, Ui.INK, true);
        title.setGravity(Gravity.CENTER);
        Ui.add(card, title, 12);
        TextView hint = Ui.text(this, "약을 드신 뒤\n아래 버튼을 눌러 주세요", 22, Ui.MUTED, false);
        hint.setGravity(Gravity.CENTER);
        Ui.add(card, hint, 28);

        Button taken = Ui.button(this, "약 먹었어요", Ui.SUCCESS, 34);
        taken.setMinHeight(Ui.dp(this, 120));
        taken.setOnClickListener(v -> onTaken(test));
        Ui.add(card, taken, 0);

        LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        int m = Ui.dp(this, 20);
        cardLp.setMargins(m, m, m, m);
        root.addView(card, cardLp);
        setContentView(root);
        root.requestApplyInsets();
    }

    private void onTaken(boolean test) {
        done = true;
        boolean notified = Doses.markTaken(this, date, slot);
        String msg;
        if (test) {
            msg = "테스트 완료\n알람이 꺼졌습니다";
        } else if (notified) {
            msg = "복용이 기록되었습니다\n보호자에게 알렸습니다";
        } else {
            msg = "복용이 기록되었습니다";
        }
        LinearLayout root = page();
        LinearLayout card = Ui.card(this);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setBackground(Ui.rounded(this, Ui.SUCCESS_SOFT, 0, 16));
        int pad = Ui.dp(this, 28);
        card.setPadding(pad, pad, pad, pad);
        TextView check = Ui.text(this, "✓", 72, Ui.SUCCESS, true);
        check.setGravity(Gravity.CENTER);
        Ui.add(card, check, 4);
        TextView t = Ui.text(this, msg, 28, Ui.SUCCESS, true);
        t.setGravity(Gravity.CENTER);
        Ui.add(card, t, 0);
        LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        int m = Ui.dp(this, 20);
        cardLp.setMargins(m, m, m, m);
        root.addView(card, cardLp);
        setContentView(root);
        root.requestApplyInsets();
        handler.postDelayed(close, 3000);
    }
}
