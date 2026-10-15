package com.mclavis.medcheck;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;

/** 월 달력: 날짜마다 1·2번째 알람 복용 여부(✅ 드심 / ❌ 안 드심). */
public class HistoryActivity extends Activity {
    private static final String[] WEEK = {"일", "월", "화", "수", "목", "금", "토"};
    private YearMonth month = YearMonth.now();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setTitle("복용 기록");
        render();
    }

    private void render() {
        Prefs prefs = new Prefs(this);
        DoseLog log = new DoseLog(this);
        LocalDate today = LocalDate.now();
        LocalDate install = prefs.installDate();
        int nowMin = LocalTime.now().getHour() * 60 + LocalTime.now().getMinute();

        LinearLayout root = Ui.column(this);
        LinearLayout nav = new LinearLayout(this);
        nav.setGravity(Gravity.CENTER_VERTICAL);
        Button prev = Ui.button(this, "◀", Ui.BLUE, 22);
        prev.setOnClickListener(v -> {
            month = month.minusMonths(1);
            render();
        });
        TextView title = Ui.text(this, month.getYear() + "년 " + month.getMonthValue() + "월", 28, Ui.INK, true);
        title.setGravity(Gravity.CENTER);
        Button next = Ui.button(this, "▶", Ui.BLUE, 22);
        next.setOnClickListener(v -> {
            month = month.plusMonths(1);
            render();
        });
        nav.addView(prev);
        nav.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        nav.addView(next);
        Ui.add(root, nav, 12);

        GridLayout grid = new GridLayout(this);
        grid.setColumnCount(7);
        for (int i = 0; i < 7; i++) {
            TextView h = Ui.text(this, WEEK[i], 18, i == 0 ? Ui.RED : Ui.GRAY, true);
            h.setGravity(Gravity.CENTER);
            grid.addView(h, cellParams());
        }
        int firstDow = month.atDay(1).getDayOfWeek().getValue() % 7; // 일요일 = 0
        for (int i = 0; i < firstDow; i++) grid.addView(new TextView(this), cellParams());

        int expected = 0, taken = 0;
        for (int day = 1; day <= month.lengthOfMonth(); day++) {
            LocalDate d = month.atDay(day);
            String key = Schedule.dateKey(d);
            StringBuilder marks = new StringBuilder();
            StringBuilder detail = new StringBuilder(d.getMonthValue() + "월 " + day + "일");
            for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
                int minute = prefs.slotMinute(slot);
                boolean due = !d.isBefore(install) && (d.isBefore(today) || (d.equals(today) && minute <= nowMin));
                if (log.isTaken(key, slot)) {
                    marks.append("✅");
                    LocalDateTime at = LocalDateTime.ofInstant(Instant.ofEpochMilli(log.takenAt(key, slot)),
                            ZoneId.systemDefault());
                    detail.append("\n").append(Messages.slotLabel(minute)).append(": ")
                            .append(Messages.clock(at.getHour(), at.getMinute())).append(" 드심");
                    taken++;
                    expected++;
                } else if (due) {
                    marks.append("❌");
                    detail.append("\n").append(Messages.slotLabel(minute)).append(": 안 드심");
                    expected++;
                } else {
                    marks.append("·");
                }
            }
            TextView cell = Ui.text(this, day + "\n" + marks, 15, Ui.INK, d.equals(today));
            cell.setGravity(Gravity.CENTER);
            if (d.equals(today)) {
                GradientDrawable bg = new GradientDrawable();
                bg.setColor(Color.rgb(0xE3, 0xF2, 0xFD));
                bg.setCornerRadius(Ui.dp(this, 8));
                cell.setBackground(bg);
            }
            String msg = detail.toString();
            cell.setOnClickListener(v -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
            grid.addView(cell, cellParams());
        }
        Ui.add(root, grid, 16);

        Ui.add(root, Ui.text(this, expected == 0 ? "아직 기록이 없어요"
                : "이번 달 복용: " + taken + " / " + expected + "회 (" + (taken * 100 / expected) + "%)",
                24, Ui.GREEN, true), 4);
        Ui.add(root, Ui.text(this, "✅ 드심   ❌ 안 드심   · 예정\n날짜를 누르면 드신 시각이 보여요", 18, Ui.GRAY, false), 0);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        setContentView(scroll);
    }

    private GridLayout.LayoutParams cellParams() {
        GridLayout.LayoutParams lp = new GridLayout.LayoutParams(
                GridLayout.spec(GridLayout.UNDEFINED), GridLayout.spec(GridLayout.UNDEFINED, 1f));
        lp.width = 0;
        lp.setMargins(2, 4, 2, 4);
        return lp;
    }
}
