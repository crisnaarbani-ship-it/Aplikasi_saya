package com.karaoke.pro;

import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import java.io.*;
import java.nio.ByteBuffer;

public class InternalAudioCapture {
    private File micPcmFile;
    private Context appCtx;
    private String trackUriStr = "";
    private double startSec = 0;

    public File prepareMicPcm(Context ctx, String uriStr, double currentSec) {
        this.appCtx = ctx.getApplicationContext();
        this.trackUriStr = uriStr != null ? uriStr : "";
        this.startSec = Math.max(0, currentSec);
        micPcmFile = new File(appCtx.getCacheDir(), "mic_vocal_48k.pcm");
        if (micPcmFile.exists()) micPcmFile.delete();
        return micPcmFile;
    }

    public String mixAndSaveToPublicMusic(String baseName, float musicGain) {
        if (micPcmFile == null || !micPcmFile.exists() || micPcmFile.length() < 100) {
            return "ERR:EMPTY_MIC";
        }
        try {
            int micSamples = (int) (micPcmFile.length() / 2);
            short[] micBuf = new short[micSamples];
            try (DataInputStream dis = new DataInputStream(new BufferedInputStream(new FileInputStream(micPcmFile)))) {
                for (int i = 0; i < micSamples; i++) {
                    int lo = dis.readUnsignedByte();
                    int hi = dis.readByte();
                    micBuf[i] = (short) ((hi << 8) | lo);
                }
            }

            // Ekstrak audio musik asli jika sedang memutar lagu/video
            short[] musicBuf = extractMusicPcm48k(trackUriStr, startSec, micSamples);

            // Gabungkan musik asli + vokal mic secara digital
            short[] mixed = new short[micSamples];
            for (int i = 0; i < micSamples; i++) {
                float v = micBuf[i];
                float m = (musicBuf != null && i < musicBuf.length) ? (musicBuf[i] * musicGain) : 0f;
                float sum = v + m;
                if (sum > 32767f) sum = 32767f;
                if (sum < -32768f) sum = -32768f;
                mixed[i] = (short) sum;
            }

            String safeName = (baseName != null && !baseName.isEmpty()) ? baseName : ("Rec_Karaoke_" + System.currentTimeMillis());
            String fileName = safeName + ".mp3";

            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Audio.Media.DISPLAY_NAME, fileName);
            cv.put(MediaStore.Audio.Media.MIME_TYPE, "audio/mpeg");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                cv.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/ProKaraoke");
            }

            ContentResolver resolver = appCtx.getContentResolver();
            Uri uri = resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) return "ERR:URI";

            long bytesWritten = 0;
            try (OutputStream out = resolver.openOutputStream(uri)) {
                writeWavHeader(out, mixed.length * 2L, 48000, 1, 16);
                byte[] outBytes = new byte[4096];
                int idx = 0;
                while (idx < mixed.length) {
                    int bPos = 0;
                    while (bPos < outBytes.length && idx < mixed.length) {
                        short s = mixed[idx++];
                        outBytes[bPos++] = (byte) (s & 0xff);
                        outBytes[bPos++] = (byte) ((s >> 8) & 0xff);
                    }
                    out.write(outBytes, 0, bPos);
                    bytesWritten += bPos;
                }
            }
            return uri.toString() + "|" + fileName + "|" + Math.max(1, bytesWritten / 1024) + " KB";
        } catch (Exception e) {
            return "ERR:" + e.getMessage();
        }
    }

    private short[] extractMusicPcm48k(String uriStr, double offsetSec, int targetSamples) {
        if (uriStr == null || uriStr.isEmpty() || uriStr.startsWith("blob:")) return null;
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec codec = null;
        try {
            extractor.setDataSource(appCtx, Uri.parse(uriStr), null);
            int audioTrackIdx = -1;
            MediaFormat format = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat mf = extractor.getTrackFormat(i);
                String mime = mf.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    audioTrackIdx = i; format = mf; break;
                }
            }
            if (audioTrackIdx == -1) return null;
            extractor.selectTrack(audioTrackIdx);
            extractor.seekTo((long) (offsetSec * 1_000_000L), MediaExtractor.SEEK_TO_CLOSEST_SYNC);

            int srcRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int srcCh = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            String mime = format.getString(MediaFormat.KEY_MIME);

            codec = MediaCodec.createDecoderByType(mime);
            codec.configure(format, null, null, 0);
            codec.start();

            short[] out = new short[targetSamples];
            int outPos = 0;
            double ratio = (double) srcRate / 48000.0;
            double srcCursor = 0;

            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean sawEOS = false;
            while (!sawEOS && outPos < targetSamples) {
                int inIdx = codec.dequeueInputBuffer(5000);
                if (inIdx >= 0) {
                    ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                    int sampleSize = extractor.readSampleData(inBuf, 0);
                    if (sampleSize < 0) {
                        codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                        sawEOS = true;
                    } else {
                        codec.queueInputBuffer(inIdx, 0, sampleSize, extractor.getSampleTime(), 0);
                        extractor.advance();
                    }
                }
                int outIdx = codec.dequeueOutputBuffer(info, 5000);
                if (outIdx >= 0) {
                    ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                    if (outBuf != null && info.size > 0) {
                        outBuf.position(info.offset);
                        int frames = info.size / (2 * srcCh);
                        short[] frameMono = new short[frames];
                        for (int f = 0; f < frames; f++) {
                            int sum = 0;
                            for (int c = 0; c < srcCh; c++) sum += outBuf.getShort();
                            frameMono[f] = (short) (sum / srcCh);
                        }
                        while ((int) srcCursor < frames && outPos < targetSamples) {
                            out[outPos++] = frameMono[(int) srcCursor];
                            srcCursor += ratio;
                        }
                        srcCursor -= frames;
                    }
                    codec.releaseOutputBuffer(outIdx, false);
                }
            }
            return out;
        } catch (Exception e) {
            return null;
        } finally {
            if (codec != null) { try { codec.stop(); codec.release(); } catch (Exception ignored) {} }
            try { extractor.release(); } catch (Exception ignored) {}
        }
    }

    private void writeWavHeader(OutputStream out, long pcmLen, int sampleRate, int channels, int bits) throws IOException {
        long totalDataLen = pcmLen + 36, byteRate = sampleRate * channels * bits / 8;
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
}
