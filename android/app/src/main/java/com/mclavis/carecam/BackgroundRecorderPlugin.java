package com.mclavis.carecam;

import android.Manifest;
import android.content.Intent;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/**
 * 웹 코드(src/native/backgroundRecorder.ts)와 네이티브 녹화 서비스를 잇는 플러그인.
 */
@CapacitorPlugin(
    name = "BackgroundRecorder",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class BackgroundRecorderPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        boolean needNotif = Build.VERSION.SDK_INT >= 33;
        boolean audio = Boolean.TRUE.equals(call.getBoolean("audio", true));
        if (getPermissionState("camera") != PermissionState.GRANTED
                || (audio && getPermissionState("microphone") != PermissionState.GRANTED)
                || (needNotif && getPermissionState("notifications") != PermissionState.GRANTED)) {
            String[] aliases = needNotif
                    ? new String[] { "camera", "microphone", "notifications" }
                    : new String[] { "camera", "microphone" };
            requestPermissionForAliases(aliases, call, "permissionsDone");
            return;
        }
        doStart(call);
    }

    @PermissionCallback
    private void permissionsDone(PluginCall call) {
        if (getPermissionState("camera") != PermissionState.GRANTED) {
            call.reject("카메라 권한이 필요합니다.", "NotAllowedError");
            return;
        }
        // 마이크·알림 권한이 거부돼도 영상만으로 녹화는 진행한다.
        doStart(call);
    }

    private void doStart(PluginCall call) {
        Intent i = new Intent(getContext(), RecordingService.class).setAction(RecordingService.ACTION_START);
        i.putExtra(RecordingService.EXTRA_SESSION_ID, call.getString("sessionId"));
        i.putExtra(RecordingService.EXTRA_QUALITY, call.getString("quality", "low"));
        i.putExtra(RecordingService.EXTRA_AUDIO, Boolean.TRUE.equals(call.getBoolean("audio", true)));
        Integer minutes = call.getInt("segmentMinutes", 5);
        i.putExtra(RecordingService.EXTRA_SEGMENT_MINUTES, minutes == null ? 5 : minutes.intValue());
        ContextCompat.startForegroundService(getContext(), i);
        JSObject ret = new JSObject();
        ret.put("started", true);
        ret.put("audio", getPermissionState("microphone") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (RecordingService.recording) {
            Intent i = new Intent(getContext(), RecordingService.class).setAction(RecordingService.ACTION_STOP);
            getContext().startService(i);
        }
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("recording", RecordingService.recording);
        ret.put("sessionId", RecordingService.currentSessionId);
        ret.put("startedAt", RecordingService.startedAt);
        ret.put("error", RecordingService.lastError);
        call.resolve(ret);
    }

    /** 저장된 모든 영상 조각의 메타데이터 */
    @PluginMethod
    public void listSegments(PluginCall call) {
        JSArray list = new JSArray();
        File root = RecordingService.recordingsDir(getContext());
        File[] sessions = root.listFiles(f -> f.isDirectory());
        if (sessions != null) {
            for (File dir : sessions) {
                File[] metas = dir.listFiles((d, name) -> name.endsWith(".json") && !name.endsWith(".motion.jsonl"));
                if (metas == null) continue;
                for (File meta : metas) {
                    try {
                        JSONObject o = new JSONObject(new String(Files.readAllBytes(meta.toPath()), StandardCharsets.UTF_8));
                        String id = o.getString("id");
                        File video = new File(dir, id + ".mp4");
                        File motion = new File(dir, id + ".motion.jsonl");
                        JSObject item = new JSObject(o.toString());
                        item.put("path", video.getAbsolutePath());
                        item.put("motionPath", motion.exists() ? motion.getAbsolutePath() : null);
                        item.put("size", video.length());
                        list.put(item);
                    } catch (Exception ignored) {
                        // 손상된 메타데이터는 건너뛴다
                    }
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("segments", list);
        call.resolve(ret);
    }

    @PluginMethod
    public void readMotion(PluginCall call) {
        String path = call.getString("path");
        File f = safeFile(path);
        if (f == null || !f.exists()) {
            call.resolve(new JSObject().put("text", ""));
            return;
        }
        try {
            call.resolve(new JSObject().put("text", new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8)));
        } catch (Exception e) {
            call.reject("움직임 기록을 읽지 못했습니다.", e);
        }
    }

    @PluginMethod
    public void deleteSegment(PluginCall call) {
        File video = safeFile(call.getString("path"));
        if (video == null) {
            call.reject("잘못된 경로입니다.");
            return;
        }
        String base = video.getName().replaceAll("\\.mp4$", "");
        File dir = video.getParentFile();
        for (String suffix : new String[] { ".mp4", ".json", ".motion.jsonl" }) {
            //noinspection ResultOfMethodCallIgnored
            new File(dir, base + suffix).delete();
        }
        String[] left = dir.list();
        //noinspection ResultOfMethodCallIgnored
        if (left != null && left.length == 0) dir.delete();
        call.resolve();
    }

    /** 앱의 녹화 폴더 밖 파일은 다루지 않는다. */
    private File safeFile(String path) {
        if (path == null) return null;
        try {
            File root = RecordingService.recordingsDir(getContext()).getCanonicalFile();
            File f = new File(path).getCanonicalFile();
            return f.getPath().startsWith(root.getPath() + File.separator) ? f : null;
        } catch (Exception e) {
            return null;
        }
    }
}
