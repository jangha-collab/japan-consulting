package com.mclavis.medcheck;

import android.app.Activity;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * 병원·약국 앱처럼 차분한 화면 조각: 흰 상단바, 연한 회청색 배경, 흰 카드, 파란 기본 버튼.
 * 어르신이 보기 쉽도록 글씨와 버튼은 크게 유지한다.
 */
public final class Ui {
    // 색상 (의료용 블루·그린 계열, 채도를 낮춰 차분하게)
    public static final int PRIMARY = Color.rgb(0x1E, 0x5A, 0x96);      // 진한 의료용 파랑
    public static final int PRIMARY_SOFT = Color.rgb(0xE8, 0xF1, 0xFA);
    public static final int SUCCESS = Color.rgb(0x1F, 0x7A, 0x5A);      // 차분한 초록
    public static final int SUCCESS_SOFT = Color.rgb(0xE6, 0xF4, 0xEE);
    public static final int DANGER = Color.rgb(0xB4, 0x3C, 0x3C);
    public static final int DANGER_SOFT = Color.rgb(0xFB, 0xEC, 0xEC);
    public static final int WARN = Color.rgb(0x9A, 0x6A, 0x00);
    public static final int WARN_SOFT = Color.rgb(0xFF, 0xF6, 0xE0);
    public static final int BG = Color.rgb(0xF3, 0xF6, 0xF9);
    public static final int SURFACE = Color.WHITE;
    public static final int BORDER = Color.rgb(0xDD, 0xE3, 0xEA);
    public static final int INK = Color.rgb(0x1C, 0x27, 0x33);
    public static final int MUTED = Color.rgb(0x5E, 0x6B, 0x78);

    private Ui() {}

    public static int dp(Context c, float dp) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, dp, c.getResources().getDisplayMetrics());
    }

    /**
     * 화면 뼈대(흰 상단바 + 스크롤되는 본문)를 만들고 본문 레이아웃을 돌려준다.
     * 안드로이드 15+ 는 화면이 상태바 밑까지 그려지므로, 상태바·내비게이션바 높이만큼 여백을 준다.
     */
    public static LinearLayout screen(Activity a, String title, String subtitle, boolean back) {
        Window w = a.getWindow();
        LinearLayout root = new LinearLayout(a);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(SURFACE);

        LinearLayout bar = new LinearLayout(a);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(SURFACE);
        bar.setPadding(dp(a, back ? 8 : 20), dp(a, 14), dp(a, 20), dp(a, 14));
        if (back) {
            TextView arrow = text(a, "‹", 34, PRIMARY, false);
            arrow.setPadding(dp(a, 8), 0, dp(a, 14), dp(a, 4));
            arrow.setOnClickListener(v -> a.finish());
            bar.addView(arrow);
        } else {
            bar.addView(logo(a, 40), new LinearLayout.LayoutParams(dp(a, 40), dp(a, 40)));
            View gap = new View(a);
            bar.addView(gap, new LinearLayout.LayoutParams(dp(a, 12), 1));
        }
        LinearLayout titles = new LinearLayout(a);
        titles.setOrientation(LinearLayout.VERTICAL);
        TextView t = text(a, title, 22, INK, true);
        t.setPadding(0, 0, 0, 0);
        titles.addView(t);
        if (subtitle != null) {
            TextView s = text(a, subtitle, 14, MUTED, false);
            s.setPadding(0, 0, 0, 0);
            titles.addView(s);
        }
        bar.addView(titles);
        root.addView(bar);
        View line = new View(a);
        line.setBackgroundColor(BORDER);
        root.addView(line, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1));

        ScrollView scroll = new ScrollView(a);
        scroll.setBackgroundColor(BG);
        scroll.setFillViewport(true);
        LinearLayout content = new LinearLayout(a);
        content.setOrientation(LinearLayout.VERTICAL);
        int p = dp(a, 16);
        content.setPadding(p, p, p, dp(a, 32));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        applySystemBars(w, root, true);
        a.setContentView(root);
        root.requestApplyInsets();
        return content;
    }

    /** 상태바를 밝은 배경 + 어두운 아이콘으로, 그리고 시스템 바 높이만큼 안쪽 여백. */
    @SuppressWarnings("deprecation")
    public static void applySystemBars(Window w, View root, boolean lightBars) {
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(lightBars ? mask : 0, mask);
            }
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        } else {
            w.setStatusBarColor(Color.WHITE);
            w.setNavigationBarColor(Color.WHITE);
            if (lightBars) {
                int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= 27) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                w.getDecorView().setSystemUiVisibility(flags);
            }
        }
    }

    /** 파란 원 안의 흰 알약 로고. */
    public static ImageView logo(Context c, int sizeDp) {
        ImageView iv = new ImageView(c);
        iv.setImageResource(R.drawable.ic_pill);
        iv.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
        int p = dp(c, sizeDp / 4f);
        iv.setPadding(p, p, p, p);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(PRIMARY);
        iv.setBackground(bg);
        return iv;
    }

    public static TextView text(Context c, String s, float sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.15f);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        t.setPadding(0, dp(c, 4), 0, dp(c, 4));
        return t;
    }

    /** 흰 카드(둥근 모서리, 옅은 테두리). */
    public static LinearLayout card(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        int p = dp(c, 18);
        l.setPadding(p, dp(c, 16), p, dp(c, 16));
        l.setBackground(rounded(c, SURFACE, BORDER, 16));
        return l;
    }

    /** 카드 위 작은 회색 제목. */
    public static TextView sectionLabel(Context c, String s) {
        TextView t = text(c, s, 15, MUTED, true);
        t.setPadding(dp(c, 4), dp(c, 8), 0, dp(c, 6));
        return t;
    }

    /** 채운 버튼(기본 동작). */
    public static Button button(Context c, String s, int color, float sp) {
        Button b = baseButton(c, s, sp);
        b.setTextColor(Color.WHITE);
        b.setBackground(ripple(c, rounded(c, color, 0, 14)));
        return b;
    }

    /** 테두리 버튼(보조 동작). */
    public static Button outlineButton(Context c, String s, int color, float sp) {
        Button b = baseButton(c, s, sp);
        b.setTextColor(color);
        b.setBackground(ripple(c, rounded(c, SURFACE, BORDER, 14)));
        return b;
    }

    /** 연한 배경 버튼(경고·안내). */
    public static Button softButton(Context c, String s, int fg, int bg, float sp) {
        Button b = baseButton(c, s, sp);
        b.setTextColor(fg);
        b.setBackground(ripple(c, rounded(c, bg, 0, 14)));
        return b;
    }

    /** 상태 표시용 작은 알약 모양 배지. */
    public static TextView badge(Context c, String s, int fg, int bg) {
        TextView t = text(c, s, 15, fg, true);
        t.setPadding(dp(c, 12), dp(c, 5), dp(c, 12), dp(c, 5));
        t.setBackground(rounded(c, bg, 0, 100));
        return t;
    }

    private static Button baseButton(Context c, String s, float sp) {
        Button b = new Button(c);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        b.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        b.setStateListAnimator(null);
        b.setElevation(0);
        int p = dp(c, 14);
        b.setPadding(p, p, p, p);
        b.setMinHeight(dp(c, 56));
        b.setGravity(Gravity.CENTER);
        return b;
    }

    public static GradientDrawable rounded(Context c, int fill, int stroke, float radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(c, radiusDp));
        if (stroke != 0) d.setStroke(dp(c, 1), stroke);
        return d;
    }

    private static RippleDrawable ripple(Context c, GradientDrawable content) {
        return new RippleDrawable(ColorStateList.valueOf(Color.argb(40, 0, 0, 0)), content, null);
    }

    /** 세로 레이아웃에 가로 꽉 차게, 아래 여백을 두고 붙인다. */
    public static void add(LinearLayout parent, View v, int marginBottomDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(parent.getContext(), marginBottomDp);
        parent.addView(v, lp);
    }

    /** 왼쪽 글씨 + 오른쪽 배지 한 줄. */
    public static LinearLayout row(Context c, View left, View right) {
        LinearLayout r = new LinearLayout(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.addView(left, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        r.addView(right);
        return r;
    }

    /** 카드 안 구분선. */
    public static View divider(Context c) {
        View v = new View(c);
        v.setBackgroundColor(BORDER);
        v.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1));
        return v;
    }
}
