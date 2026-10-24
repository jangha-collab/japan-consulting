package com.mclavis.medcheck;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Locale;

/**
 * 홈 화면 맨 위에 보이는 손주 사진. 고른 사진을 줄여서 앱 전용 폴더에 복사해 두므로,
 * 갤러리에서 원본을 지워도 계속 보인다.
 */
public final class PhotoStore {
    private static final int MAX_PX = 1600;

    private PhotoStore() {}

    private static File dir(Context context) {
        File d = new File(context.getFilesDir(), "photos");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** 추가한 순서대로. */
    public static File[] list(Context context) {
        File[] files = dir(context).listFiles((d, name) -> name.endsWith(".jpg"));
        if (files == null) return new File[0];
        Arrays.sort(files);
        return files;
    }

    /** 고른 사진을 줄이고(가로·세로 최대 1600px) 회전을 바로잡아 저장한다. */
    public static void add(Context context, Uri uri) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = context.getContentResolver().openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw new IOException("사진이 아니에요: " + uri);
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight, MAX_PX);
        Bitmap bmp;
        try (InputStream in = context.getContentResolver().openInputStream(uri)) {
            bmp = BitmapFactory.decodeStream(in, null, opts);
        }
        if (bmp == null) throw new IOException("사진을 읽지 못했어요: " + uri);
        int rotation = 0;
        try (InputStream in = context.getContentResolver().openInputStream(uri)) {
            int o = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            if (o == ExifInterface.ORIENTATION_ROTATE_90) rotation = 90;
            else if (o == ExifInterface.ORIENTATION_ROTATE_180) rotation = 180;
            else if (o == ExifInterface.ORIENTATION_ROTATE_270) rotation = 270;
        } catch (IOException ignored) {
        }
        if (rotation != 0) {
            Matrix m = new Matrix();
            m.postRotate(rotation);
            Bitmap r = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
            bmp.recycle();
            bmp = r;
        }
        // 여러 장을 연달아 넣으면 같은 밀리초가 나올 수 있어 번호를 붙여 겹치지 않게 한다(이름순 = 추가순).
        long ms = System.currentTimeMillis();
        File out;
        int seq = 0;
        do {
            out = new File(dir(context), ms + "-" + String.format(Locale.ROOT, "%03d", seq++) + ".jpg");
        } while (!out.createNewFile()); // 확인과 생성을 한 번에(동시에 넣어도 같은 이름을 쓰지 않는다)
        try (OutputStream os = new FileOutputStream(out)) {
            bmp.compress(Bitmap.CompressFormat.JPEG, 88, os);
        } finally {
            bmp.recycle();
        }
    }

    /** 화면에 맞게(가로·세로 최대 maxPx 근처) 줄여 읽는다. */
    public static Bitmap load(File file, int maxPx) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight, maxPx);
        return BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
    }

    public static void remove(File file) {
        file.delete();
    }

    private static int sampleSize(int w, int h, int maxPx) {
        int s = 1;
        while (w / (s * 2) >= maxPx || h / (s * 2) >= maxPx) s *= 2;
        return s;
    }
}
