package com.mclavis.medcheck;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.telephony.SmsManager;
import android.util.Log;
import java.util.ArrayList;
import java.util.List;

/** 등록된 보호자 번호 전체에 문자를 보낸다(어머니 휴대폰 요금제로 발송). */
public final class SmsSender {
    private static final String TAG = "MedCheckSms";

    private SmsSender() {}

    public static boolean canSend(Context context) {
        return context.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    /** 보낸 번호 수를 돌려준다. 권한이 없거나 번호가 없으면 0. */
    public static int sendToGuardians(Context context, String text) {
        List<String> numbers = new Prefs(context).guardians();
        if (numbers.isEmpty() || !canSend(context)) {
            Log.w(TAG, "문자 미발송: 번호 " + numbers.size() + "개, 권한 " + canSend(context));
            return 0;
        }
        SmsManager sms = Build.VERSION.SDK_INT >= 31
                ? context.getSystemService(SmsManager.class)
                : SmsManager.getDefault();
        int sent = 0;
        for (String number : numbers) {
            try {
                ArrayList<String> parts = sms.divideMessage(text);
                if (parts.size() == 1) {
                    sms.sendTextMessage(number, null, text, null, null);
                } else {
                    sms.sendMultipartTextMessage(number, null, parts, null, null);
                }
                sent++;
            } catch (RuntimeException e) {
                Log.e(TAG, "문자 발송 실패: " + number, e);
            }
        }
        return sent;
    }
}
