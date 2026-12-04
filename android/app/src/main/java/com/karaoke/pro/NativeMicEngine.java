package com.karaoke.pro;

import android.content.Context;
import android.media.*;
import android.os.Build;
import java.io.*;

public class NativeMicEngine {
    private AudioRecord audioRecord;
    private AudioTrack audioTrack;
    private Thread workerThread;
    private volatile boolean isRunning = false;
    private volatile float micVolume = 0.8f;
    private volatile float echoAmount = 0.0f;
    private volatile float ncLevel = 0.5f;
    private volatile boolean ncEnabled = true;

    private volatile float gateThreshold = 0.25f;
    private volatile float compAmount = 0.40f;
    private volatile float warmthAmount = 0.30f;
    private volatile boolean antiFeedbackOn = true;
    private volatile String vocalChar = "natural";

    private volatile boolean isRecordingFile = false;
    private volatile boolean isRecordingPaused = false;
    private FileOutputStream recFileOut = null;

    private AudioDeviceInfo preferredInput = null;
    private AudioDeviceInfo preferredOutput = null;
    private String inputRouteMode = "hp";

    public void setDevices(AudioDeviceInfo inDev, AudioDeviceInfo outDev, String inMode) {
        this.preferredInput = inDev;
        this.preferredOutput = outDev;
        this.inputRouteMode = inMode != null ? inMode : "hp";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (audioRecord != null && inDev != null) audioRecord.setPreferredDevice(inDev);
            if (audioTrack != null && outDev != null) audioTrack.setPreferredDevice(outDev);
        }
    }

    public void setParams(float vol, float echo, boolean ncOn, float ncLvl) {
        this.micVolume = vol;
        this.echoAmount = echo;
        this.ncEnabled = ncOn;
        this.ncLevel = ncLvl;
    }

    public void setStudioVocalFx(float gate, float comp, float warmth, boolean antiFb, String vChar) {
        this.gateThreshold = gate;
        this.compAmount = comp;
        this.warmthAmount = warmth;
        this.antiFeedbackOn = antiFb;
        this.vocalChar = vChar != null ? vChar : "natural";
    }

    public synchronized void startRecordingToFile(File pcmFile) {
        stopRecordingToFile();
        try {
            recFileOut = new FileOutputStream(pcmFile);
            isRecordingPaused = false;
            isRecordingFile = true;
        } catch (Exception ignored) {}
    }

    public void setRecordingPaused(boolean p) { this.isRecordingPaused = p; }

    public synchronized void stopRecordingToFile() {
        isRecordingFile = false;
        if (recFileOut != null) {
            try { recFileOut.flush(); recFileOut.close(); } catch (Exception ignored) {}
            recFileOut = null;
        }
    }

    public synchronized void start(Context ctx) {
        stop();
        int sampleRate = 48000;
        int inBufSize = AudioRecord.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        int outBufSize = AudioTrack.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        int bufSize = Math.max(inBufSize, outBufSize);

        boolean outIsSpeaker = preferredOutput != null && preferredOutput.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER;
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        if (am != null && outIsSpeaker) {
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            am.setSpeakerphoneOn(true);
        }

        int audioSource = MediaRecorder.AudioSource.MIC;
        if ("hp".equals(inputRouteMode)) audioSource = MediaRecorder.AudioSource.CAMCORDER;
        else if ("bt".equals(inputRouteMode)) audioSource = MediaRecorder.AudioSource.VOICE_COMMUNICATION;

        try {
            audioRecord = new AudioRecord(audioSource, sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufSize);
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(outIsSpeaker ? AudioAttributes.USAGE_VOICE_COMMUNICATION : AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
            AudioFormat format = new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(sampleRate)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build();
            AudioTrack.Builder tb = new AudioTrack.Builder()
                .setAudioAttributes(attrs).setAudioFormat(format).setBufferSizeInBytes(bufSize).setTransferMode(AudioTrack.MODE_STREAM);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) tb.setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY);
            audioTrack = tb.build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                if (preferredInput != null) audioRecord.setPreferredDevice(preferredInput);
                if (preferredOutput != null) audioTrack.setPreferredDevice(preferredOutput);
            }
            if (audioRecord.getState() != AudioRecord.STATE_INITIALIZED) return;

            isRunning = true;
            audioRecord.startRecording();
            audioTrack.play();

            workerThread = new Thread(() -> {
                short[] buffer = new short[256];
                byte[] byteOut = new byte[512];
                short[] delayRing = new short[sampleRate / 4];
                short[] stageRing = new short[sampleRate / 12];
                int delayPos = 0, stagePos = 0;
                float lastSample = 0f, prevIn = 0f, env = 0f;

                while (isRunning) {
                    int read = audioRecord.read(buffer, 0, buffer.length);
                    if (read > 0) {
                        double sumSq = 0;
                        for (int i = 0; i < read; i++) sumSq += buffer[i] * buffer[i];
                        double rms = Math.sqrt(sumSq / read);
                        float gateMul = (gateThreshold > 0.01f && rms < (gateThreshold * 1100.0)) ? 0.0f : 1.0f;

                        for (int i = 0; i < read; i++) {
                            float raw = buffer[i] * gateMul;
                            float deEss = (ncEnabled ? ncLevel * 0.55f : 0f) + (warmthAmount * 0.35f);
                            if (deEss > 0.02f) {
                                float alpha = Math.max(0.20f, 1.0f - Math.min(0.75f, deEss));
                                raw = lastSample + alpha * (raw - lastSample);
                                lastSample = raw;
                            }

                            float norm = raw / 32768f;
                            if ("radio".equals(vocalChar)) norm = (norm * 1.35f) - (prevIn * 0.35f);
                            else if ("pop".equals(vocalChar)) norm = (float) Math.tanh(norm * (1.15f + warmthAmount * 0.8f));
                            else if (warmthAmount > 0.05f) norm = (float) Math.tanh(norm * (1.0f + warmthAmount * 0.65f));
                            prevIn = raw / 32768f;

                            env = 0.92f * env + 0.08f * Math.abs(norm);
                            if (compAmount > 0.02f && env > 0.12f) {
                                norm *= (1.0f / (1.0f + compAmount * 2.2f * (env - 0.12f))) * (1.0f + compAmount * 0.45f);
                            }
                            if (antiFeedbackOn && Math.abs(norm) > 0.82f) {
                                norm = Math.signum(norm) * (0.82f + (Math.abs(norm) - 0.82f) * 0.25f);
                            }

                            float s = norm * 32768f * micVolume;
                            if ("stage".equals(vocalChar)) {
                                float stg = stageRing[stagePos];
                                stageRing[stagePos] = (short) Math.max(-32768, Math.min(32767, s));
                                s += stg * 0.28f;
                                stagePos = (stagePos + 1) % stageRing.length;
                            }
                            if (echoAmount > 0.01f) {
                                float delayed = delayRing[delayPos];
                                delayRing[delayPos] = (short) Math.max(-32768, Math.min(32767, s + delayed * (echoAmount * 0.65f)));
                                s += delayed * echoAmount;
                                delayPos = (delayPos + 1) % delayRing.length;
                            }
                            if (s > 32767f) s = 32767f;
                            if (s < -32768f) s = -32768f;
                            short outS = (short) s;
                            buffer[i] = outS;
                            byteOut[i * 2] = (byte) (outS & 0xff);
                            byteOut[i * 2 + 1] = (byte) ((outS >> 8) & 0xff);
                        }
                        audioTrack.write(buffer, 0, read);
                        if (isRecordingFile && !isRecordingPaused && recFileOut != null) {
                            try { recFileOut.write(byteOut, 0, read * 2); } catch (Exception ignored) {}
                        }
                    }
                }
            }, "NativeMicStudioPro");
            workerThread.setPriority(Thread.MAX_PRIORITY);
            workerThread.start();
        } catch (Exception e) { stop(); }
    }

    public synchronized void stop() {
        isRunning = false;
        if (workerThread != null) { try { workerThread.join(150); } catch (Exception ignored) {} workerThread = null; }
        if (audioRecord != null) { try { audioRecord.stop(); audioRecord.release(); } catch (Exception ignored) {} audioRecord = null; }
        if (audioTrack != null) { try { audioTrack.stop(); audioTrack.release(); } catch (Exception ignored) {} audioTrack = null; }
    }
}
