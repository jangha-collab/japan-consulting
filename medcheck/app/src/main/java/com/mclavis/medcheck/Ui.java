package com.mclavis.medcheck;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** 어르신이 보기 쉬운 큰 글씨·큰 버튼 화면 조각. */
public final class Ui {
    public static final int GREEN = Color.rgb(0x1B, 0x7F, 0x3B);
    public static final int RED = Color.rgb(0xC6, 0x28, 0x28);
    public static final int BLUE = Color.rgb(0x15, 0x65, 0xC0);
    public static final int GRAY = Color.rgb(0x60, 0x60, 0x60);
    public static final int INK = Color.rgb(0x21, 0x21, 0x21);

    private Ui() {}

    public static int dp(Context c, float dp) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, dp, c.getResources().getDisplayMetrics());
    }

    public static LinearLayout column(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        int p = dp(c, 20);
        l.setPadding(p, p, p, p);
        return l;
    }

    public static TextView text(Context c, String s, float sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(c, 6), 0, dp(c, 6));
        return t;
    }

    public static Button button(Context c, String s, int color, float sp) {
        Button b = new Button(c);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        b.setTextColor(Color.WHITE);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(c, 16));
        b.setBackground(bg);
        int p = dp(c, 14);
        b.setPadding(p, p, p, p);
        b.setGravity(Gravity.CENTER);
        return b;
    }

    /** 세로 레이아웃에 가로 꽉 차게, 아래 여백을 두고 붙인다. */
    public static void add(LinearLayout parent, android.view.View v, int marginBottomDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(parent.getContext(), marginBottomDp);
        parent.addView(v, lp);
    }
}
