package com.karaoke.pro;

import android.content.*;
import android.media.*;
import android.media.projection.MediaProjection;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import java.io.*;

public class InternalAudioCapture {
    private AudioRecord captureRecord;
    private Thread captureThread;
    private volatile boolean isCapturing = false;
    private volatile boolean isPaused = false;
    private File tempPcmFile;
    private Context appCtx;

    public void setPaused(boolean p) { this.isPaused = p; }

    public synchronized boolean start(Context ctx, MediaProjection projection) {
        stop();
        this.appCtx = ctx.getApplicationContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || projection == null) return false;

        int sampleRate = 44100;
        int channelConfig = AudioFormat.CHANNEL_IN_MONO;
        int audioFormat = AudioFormat.ENCODING_PCM_16BIT;
        int bufSize = AudioRecord.getMinBufferSize(sampleRate, channelConfig, audioFormat) * 2;

        try {
            AudioPlaybackCaptureConfiguration config = new AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                .build();

            AudioFormat format = new AudioFormat.Builder()
                .setEncoding(audioFormat)
                .setSampleRate(sampleRate)
                .setChannelMask(channelConfig)
                .build();

            captureRecord = new AudioRecord.Builder()
                .setAudioFormat(format)
                .setBufferSizeInBytes(bufSize)
                .setAudioPlaybackCaptureConfig(config)
                .build();

            if (captureRecord.getState() != AudioRecord.STATE_INITIALIZED) return false;

            tempPcmFile = new File(appCtx.getCacheDir(), "capture_raw.pcm");
            if (tempPcmFile.exists()) tempPcmFile.delete();

            isCapturing = true;
            isPaused = false;
            captureRecord.startRecording();

            captureThread = new Thread(() -> {
                byte[] buffer = new byte[2048];
                try (FileOutputStream fos = new FileOutputStream(tempPcmFile)) {
                    while (isCapturing) {
                        int read = captureRecord.read(buffer, 0, buffer.length);
                        if (read > 0 && !isPaused) {
                            fos.write(buffer, 0, read);
                        }
                    }
                } catch (Exception ignored) {}
            }, "InternalCapturePCM");
            captureThread.start();
            return true;
        } catch (Exception e) {
            stop();
            return false;
        }
    }

    public synchronized String stopAndSaveToPublicMusic(String baseName) {
        isCapturing = false;
        if (captureThread != null) {
            try { captureThread.join(350); } catch (Exception ignored) {}
            captureThread = null;
        }
        if (captureRecord != null) {
            try { captureRecord.stop(); captureRecord.release(); } catch (Exception ignored) {}
            captureRecord = null;
        }
        if (tempPcmFile == null || !tempPcmFile.exists() || tempPcmFile.length() < 100) return "ERR:EMPTY";

        try {
            String safeName = (baseName != null && !baseName.isEmpty()) ? baseName : ("Rec_Karaoke_" + System.currentTimeMillis());
            String fileName = safeName + ".wav";
            long pcmLen = tempPcmFile.length();

            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Audio.Media.DISPLAY_NAME, fileName);
            cv.put(MediaStore.Audio.Media.MIME_TYPE, "audio/wav");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                cv.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/ProKaraoke");
            }

            ContentResolver resolver = appCtx.getContentResolver();
            Uri uri = resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) return "ERR:URI";

            try (OutputStream out = resolver.openOutputStream(uri); FileInputStream in = new FileInputStream(tempPcmFile)) {
                writeWavHeader(out, pcmLen, 44100, 1, 16);
                byte[] buf = new byte[4096];
                int r;
                while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
            }
            return uri.toString() + "|" + fileName + "|" + (pcmLen / 1024) + " KB";
        } catch (Exception e) {
            return "ERR:" + e.getMessage();
        }
    }

    private void writeWavHeader(OutputStream out, long pcmLen, int sampleRate, int channels, int bits) throws IOException {
        long totalDataLen = pcmLen + 36;
        long byteRate = sampleRate * channels * bits / 8;
        byte[] h = new byte[44];
        h[0]='R'; h[1]='I'; h[2]='F'; h[3]='F';
        h[4]=(byte)(totalDataLen&0xff); h[5]=(byte)((totalDataLen>>8)&0xff); h[6]=(byte)((totalDataLen>>16)&0xff); h[7]=(byte)((totalDataLen>>24)&0xff);
        h[8]='W'; h[9]='A'; h[10]='V'; h[11]='E';
        h[12]='f'; h[13]='m'; h[14]='t'; h[15]=' ';
        h[16]=16; h[20]=1; h[22]=(byte)channels;
        h[24]=(byte)(sampleRate&0xff); h[25]=(byte)((sampleRate>>8)&0xff); h[26]=(byte)((sampleRate>>16)&0xff); h[27]=(byte)((sampleRate>>24)&0xff);
        h[28]=(byte)(byteRate&0xff); h[29]=(byte)((byteRate>>8)&0xff); h[30]=(byte)((byteRate>>16)&0xff); h[31]=(byte)((byteRate>>24)&0xff);
        h[32]=(byte)(channels*bits/8); h[34]=(byte)bits;
        h[36]='d'; h[37]='a'; h[38]='t'; h[39]='a';
        h[40]=(byte)(pcmLen&0xff); h[41]=(byte)((pcmLen>>8)&0xff); h[42]=(byte)((pcmLen>>16)&0xff); h[43]=(byte)((pcmLen>>24)&0xff);
        out.write(h);
    }

    public synchronized void stop() {
        isCapturing = false;
        if (captureThread != null) { try { captureThread.join(150); } catch (Exception ignored) {} captureThread = null; }
        if (captureRecord != null) { try { captureRecord.stop(); captureRecord.release(); } catch (Exception ignored) {} captureRecord = null; }
    }
}
