package com.mclavis.medcheck;

import android.content.Context;
import android.os.Build;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.LocalDateTime;

/** 앱이 갑자기 종료될 때 오류 내용을 저장해 두었다가, 다음에 앱을 열면 보여 주고 보낼 수 있게 한다. */
public final class CrashLog {
    private static final String FILE = "last_crash.txt";

    private CrashLog() {}

    /** Application 시작 때 한 번 설치. 저장만 하고 원래 처리(앱 종료)는 그대로 넘긴다. */
    public static void install(Context context) {
        Context app = context.getApplicationContext();
        Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            try {
                save(app, thread, error);
            } catch (Throwable ignored) {
                // 기록 실패가 원래 오류를 가리지 않게 한다.
            }
            if (previous != null) previous.uncaughtException(thread, error);
        });
    }

    private static void save(Context context, Thread thread, Throwable error) throws IOException {
        StringWriter sw = new StringWriter();
        PrintWriter pw = new PrintWriter(sw);
        pw.println("[약 먹었어요 오류 기록]");
        pw.println("시각: " + LocalDateTime.now());
        pw.println("앱 버전: " + versionName(context));
        pw.println("기기: " + Build.MANUFACTURER + " " + Build.MODEL + " / Android " + Build.VERSION.RELEASE
                + " (API " + Build.VERSION.SDK_INT + ")");
        pw.println("스레드: " + thread.getName());
        pw.println();
        error.printStackTrace(pw);
        pw.flush();
        try (FileOutputStream os = new FileOutputStream(new File(context.getFilesDir(), FILE))) {
            os.write(sw.toString().getBytes(StandardCharsets.UTF_8));
        }
    }

    /** 저장된 오류 내용. 없으면 null. */
    public static String read(Context context) {
        File f = new File(context.getFilesDir(), FILE);
        if (!f.exists()) return null;
        try {
            return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    public static void clear(Context context) {
        new File(context.getFilesDir(), FILE).delete();
    }

    private static String versionName(Context context) {
        try {
            return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }
}
