package com.mclavis.medcheck;

import android.app.Activity;
import android.os.Bundle;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.widget.Button;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;

/** 월 달력: 날짜마다 회차별 복용 여부를 점으로 표시(초록 복용 / 빨강 미복용 / 회색 예정). */
public class HistoryActivity extends Activity {
    private static final String[] WEEK = {"일", "월", "화", "수", "목", "금", "토"};
    private static final int DOT_NONE = 0xFFC9D2DC;
    private YearMonth month = YearMonth.now();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        render();
    }

    private void render() {
        Prefs prefs = new Prefs(this);
        DoseLog log = new DoseLog(this);
        LocalDate today = LocalDate.now();
        LocalDate install = prefs.installDate();
        int nowMin = LocalTime.now().getHour() * 60 + LocalTime.now().getMinute();

        LinearLayout root = Ui.screen(this, "복약 기록", null, true);

        LinearLayout card = Ui.card(this);
        Button prev = Ui.outlineButton(this, "‹", Ui.PRIMARY, 22);
        prev.setMinWidth(Ui.dp(this, 56));
        prev.setOnClickListener(v -> {
            month = month.minusMonths(1);
            render();
        });
        Button next = Ui.outlineButton(this, "›", Ui.PRIMARY, 22);
        next.setMinWidth(Ui.dp(this, 56));
        next.setOnClickListener(v -> {
            month = month.plusMonths(1);
            render();
        });
        TextView title = Ui.text(this, month.getYear() + "년 " + month.getMonthValue() + "월", 22, Ui.INK, true);
        title.setGravity(Gravity.CENTER);
        LinearLayout nav = new LinearLayout(this);
        nav.setGravity(Gravity.CENTER_VERTICAL);
        nav.addView(prev);
        nav.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        nav.addView(next);
        Ui.add(card, nav, 12);

        GridLayout grid = new GridLayout(this);
        grid.setColumnCount(7);
        for (int i = 0; i < 7; i++) {
            TextView h = Ui.text(this, WEEK[i], 15, i == 0 ? Ui.DANGER : Ui.MUTED, true);
            h.setGravity(Gravity.CENTER);
            grid.addView(h, cellParams());
        }
        int firstDow = month.atDay(1).getDayOfWeek().getValue() % 7; // 일요일 = 0
        for (int i = 0; i < firstDow; i++) grid.addView(new TextView(this), cellParams());

        int expected = 0, taken = 0;
        for (int day = 1; day <= month.lengthOfMonth(); day++) {
            LocalDate d = month.atDay(day);
            String key = Schedule.dateKey(d);
            SpannableStringBuilder sb = new SpannableStringBuilder(day + "\n");
            StringBuilder detail = new StringBuilder(d.getMonthValue() + "월 " + day + "일");
            for (int slot = 0; slot < Prefs.SLOT_COUNT; slot++) {
                int minute = prefs.slotMinute(slot);
                boolean due = !d.isBefore(install) && (d.isBefore(today) || (d.equals(today) && minute <= nowMin));
                int color;
                if (log.isTaken(key, slot)) {
                    color = Ui.SUCCESS;
                    LocalDateTime at = LocalDateTime.ofInstant(Instant.ofEpochMilli(log.takenAt(key, slot)),
                            ZoneId.systemDefault());
                    detail.append("\n").append(Messages.slotLabel(minute)).append(": ")
                            .append(Messages.clock(at.getHour(), at.getMinute())).append(" 복용");
                    taken++;
                    expected++;
                } else if (due) {
                    color = Ui.DANGER;
                    detail.append("\n").append(Messages.slotLabel(minute)).append(": 미복용");
                    expected++;
                } else {
                    color = DOT_NONE;
                }
                int start = sb.length();
                sb.append("●");
                sb.setSpan(new ForegroundColorSpan(color), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
            TextView cell = Ui.text(this, "", 16, Ui.INK, d.equals(today));
            cell.setText(sb);
            cell.setGravity(Gravity.CENTER);
            cell.setPadding(0, Ui.dp(this, 6), 0, Ui.dp(this, 6));
            if (d.equals(today)) cell.setBackground(Ui.rounded(this, Ui.PRIMARY_SOFT, 0, 10));
            String msg = detail.toString();
            cell.setOnClickListener(v -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
            grid.addView(cell, cellParams());
        }
        Ui.add(card, grid, 8);
        SpannableStringBuilder legend = new SpannableStringBuilder();
        appendDot(legend, Ui.SUCCESS, " 복용   ");
        appendDot(legend, Ui.DANGER, " 미복용   ");
        appendDot(legend, DOT_NONE, " 예정");
        TextView lt = Ui.text(this, "", 15, Ui.MUTED, false);
        lt.setText(legend);
        lt.setGravity(Gravity.CENTER);
        Ui.add(card, lt, 0);
        Ui.add(root, card, 16);

        LinearLayout summary = Ui.card(this);
        Ui.add(summary, Ui.text(this, "이번 달 복약률", 16, Ui.MUTED, false), 0);
        Ui.add(summary, Ui.text(this, expected == 0 ? "기록 없음"
                : (taken * 100 / expected) + "%   (" + taken + " / " + expected + "회)", 26, Ui.PRIMARY, true), 4);
        Ui.add(summary, Ui.text(this, "날짜를 누르면 복용 시각을 볼 수 있습니다.", 15, Ui.MUTED, false), 0);
        Ui.add(root, summary, 0);
    }

    private static void appendDot(SpannableStringBuilder sb, int color, String label) {
        int start = sb.length();
        sb.append("●");
        sb.setSpan(new ForegroundColorSpan(color), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sb.append(label);
    }

    private GridLayout.LayoutParams cellParams() {
        GridLayout.LayoutParams lp = new GridLayout.LayoutParams(
                GridLayout.spec(GridLayout.UNDEFINED), GridLayout.spec(GridLayout.UNDEFINED, 1f));
        lp.width = 0;
        lp.setMargins(2, 3, 2, 3);
        return lp;
    }
}
