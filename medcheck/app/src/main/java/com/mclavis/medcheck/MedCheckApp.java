package com.mclavis.medcheck;

import android.app.Application;

/** 앱 시작점: 오류 기록기를 설치한다. */
public class MedCheckApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        CrashLog.install(this);
    }
}
