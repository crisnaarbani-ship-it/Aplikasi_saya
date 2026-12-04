package com.karaoke.pro;

import android.content.Context;
import android.media.*;
import android.media.projection.MediaProjection;
import android.os.Build;
import android.util.Base64;
import java.io.*;

public class InternalAudioCapture {
    private AudioRecord captureRecord;
    private Thread captureThread;
    private volatile boolean isCapturing = false;
    private volatile boolean isPaused = false;
    private File tempPcmFile;
    private File outWavFile;

    public void setPaused(boolean p) {
        this.isPaused = p;
    }

    public synchronized void start(Context ctx, MediaProjection projection) {
        stop();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || projection == null) return;

        int sampleRate = 44100;
        int channelConfig = AudioFormat.CHANNEL_IN_MONO;
        int audioFormat = AudioFormat.ENCODING_PCM_16BIT;
        int bufSize = AudioRecord.getMinBufferSize(sampleRate, channelConfig, audioFormat) * 2;

        try {
            AudioPlaybackCaptureConfiguration config = new AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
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

            if (captureRecord.getState() != AudioRecord.STATE_INITIALIZED) return;

            tempPcmFile = new File(ctx.getCacheDir(), "temp_capture.pcm");
            outWavFile = new File(ctx.getCacheDir(), "last_capture.wav");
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
            }, "InternalCaptureThread");
            captureThread.start();
        } catch (Exception e) {
            stop();
        }
    }

    public synchronized String stopAndGetBase64Wav() {
        isCapturing = false;
        if (captureThread != null) {
            try { captureThread.join(300); } catch (Exception ignored) {}
            captureThread = null;
        }
        if (captureRecord != null) {
            try { captureRecord.stop(); captureRecord.release(); } catch (Exception ignored) {}
            captureRecord = null;
        }
        if (tempPcmFile == null || !tempPcmFile.exists() || tempPcmFile.length() == 0) return "";

        try {
            long pcmLen = tempPcmFile.length();
            writeWavFile(tempPcmFile, outWavFile, pcmLen, 44100, 1, 16);
            byte[] wavBytes = new byte[(int) outWavFile.length()];
            try (FileInputStream fis = new FileInputStream(outWavFile)) {
                fis.read(wavBytes);
            }
            return Base64.encodeToString(wavBytes, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    private void writeWavFile(File pcmFile, File wavFile, long pcmLen, int sampleRate, int channels, int bits) throws IOException {
        long totalDataLen = pcmLen + 36;
        long byteRate = sampleRate * channels * bits / 8;
        byte[] header = new byte[44];
        header[0]='R'; header[1]='I'; header[2]='F'; header[3]='F';
        header[4]=(byte)(totalDataLen & 0xff); header[5]=(byte)((totalDataLen>>8)&0xff); header[6]=(byte)((totalDataLen>>16)&0xff); header[7]=(byte)((totalDataLen>>24)&0xff);
        header[8]='W'; header[9]='A'; header[10]='V'; header[11]='E';
        header[12]='f'; header[13]='m'; header[14]='t'; header[15]=' ';
        header[16]=16; header[17]=0; header[18]=0; header[19]=0;
        header[20]=1; header[21]=0;
        header[22]=(byte)channels; header[23]=0;
        header[24]=(byte)(sampleRate&0xff); header[25]=(byte)((sampleRate>>8)&0xff); header[26]=(byte)((sampleRate>>16)&0xff); header[27]=(byte)((sampleRate>>24)&0xff);
        header[28]=(byte)(byteRate&0xff); header[29]=(byte)((byteRate>>8)&0xff); header[30]=(byte)((byteRate>>16)&0xff); header[31]=(byte)((byteRate>>24)&0xff);
        header[32]=(byte)(channels*bits/8); header[33]=0;
        header[34]=(byte)bits; header[35]=0;
        header[36]='d'; header[37]='a'; header[38]='t'; header[39]='a';
        header[40]=(byte)(pcmLen&0xff); header[41]=(byte)((pcmLen>>8)&0xff); header[42]=(byte)((pcmLen>>16)&0xff); header[43]=(byte)((pcmLen>>24)&0xff);

        try (FileOutputStream out = new FileOutputStream(wavFile); FileInputStream in = new FileInputStream(pcmFile)) {
            out.write(header);
            byte[] buf = new byte[4096];
            int r;
            while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
        }
    }

    public synchronized void stop() {
        isCapturing = false;
        if (captureThread != null) {
            try { captureThread.join(150); } catch (Exception ignored) {}
            captureThread = null;
        }
        if (captureRecord != null) {
            try { captureRecord.stop(); captureRecord.release(); } catch (Exception ignored) {}
            captureRecord = null;
        }
    }
}
