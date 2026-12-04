package com.karaoke.pro;

import android.content.*;
import android.media.*;
import android.media.projection.MediaProjection;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import java.io.*;

public class InternalAudioCapture {
    private MediaRecorder recorder;
    private File tempFile;
    private Context appCtx;
    private volatile boolean isPaused = false;

    public void setPaused(boolean p) {
        this.isPaused = p;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && recorder != null) {
            try {
                if (p) recorder.pause();
                else recorder.resume();
            } catch (Exception ignored) {}
        }
    }

    public synchronized boolean start(Context ctx, MediaProjection projection) {
        stop();
        this.appCtx = ctx.getApplicationContext();
        try {
            tempFile = new File(appCtx.getCacheDir(), "rec_temp.m4a");
            if (tempFile.exists()) tempFile.delete();

            recorder = new MediaRecorder();
            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioSamplingRate(44100);
            recorder.setAudioEncodingBitRate(128000);
            recorder.setOutputFile(tempFile.getAbsolutePath());
            recorder.prepare();
            recorder.start();
            return true;
        } catch (Exception e) {
            stop();
            return false;
        }
    }

    public synchronized String stopAndSaveToPublicMusic(String baseName) {
        if (recorder != null) {
            try { recorder.stop(); } catch (Exception ignored) {}
            try { recorder.release(); } catch (Exception ignored) {}
            recorder = null;
        }
        if (tempFile == null || !tempFile.exists() || tempFile.length() < 100) return "ERR:EMPTY";

        try {
            String safeName = (baseName != null && !baseName.isEmpty()) ? baseName : ("Rec_Karaoke_" + System.currentTimeMillis());
            String fileName = safeName + ".mp3";
            long len = tempFile.length();

            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Audio.Media.DISPLAY_NAME, fileName);
            cv.put(MediaStore.Audio.Media.MIME_TYPE, "audio/mpeg");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                cv.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/ProKaraoke");
            }

            ContentResolver resolver = appCtx.getContentResolver();
            Uri uri = resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) return "ERR:URI";

            try (OutputStream out = resolver.openOutputStream(uri); FileInputStream in = new FileInputStream(tempFile)) {
                byte[] buf = new byte[4096];
                int r;
                while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
            }
            return uri.toString() + "|" + fileName + "|" + (len / 1024) + " KB";
        } catch (Exception e) {
            return "ERR:" + e.getMessage();
        }
    }

    public synchronized void stop() {
        if (recorder != null) {
            try { recorder.stop(); } catch (Exception ignored) {}
            try { recorder.release(); } catch (Exception ignored) {}
            recorder = null;
        }
    }
}
