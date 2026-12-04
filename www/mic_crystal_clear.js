(function() {
    // 1. Intercept getUserMedia agar memprioritaskan 48kHz, low-latency, tanpa pemotongan suku kata (anti patah-patah)
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const origGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = function(constraints) {
            if (constraints && constraints.audio) {
                const isObj = typeof constraints.audio === 'object';
                const base = isObj ? Object.assign({}, constraints.audio) : {};
                // Matikan pemotongan agresif WebRTC yang bikin vokal karaoke patah-patah & mendem
                base.echoCancellation = false;
                base.noiseSuppression = false;
                base.autoGainControl = false;
                base.sampleRate = { ideal: 48000 };
                base.channelCount = { ideal: 1 };
                base.latency = { ideal: 0.01 };
                constraints = Object.assign({}, constraints, { audio: base });
            }
            return origGetUserMedia(constraints);
        };
    }

    // 2. Sisipkan rantai filter kejernihan vokal (Anti-Mendem & Vocal Presence) ke AudioContext
    const OrigAudioCtx = window.AudioContext || window.webkitAudioContext;
    if (OrigAudioCtx && !OrigAudioCtx._pkPatched) {
        const origCreateMediaStreamSource = OrigAudioCtx.prototype.createMediaStreamSource;
        OrigAudioCtx.prototype.createMediaStreamSource = function(stream) {
            const src = origCreateMediaStreamSource.call(this, stream);
            try {
                // High-Pass 85Hz: buang gumaman rendah penyebab suara mendem
                const hpf = this.createBiquadFilter();
                hpf.type = 'highpass';
                hpf.frequency.value = 85;
                hpf.Q.value = 0.7;

                // Vocal Clarity 3.5kHz (+4.5 dB): pertegas artikulasi huruf vokal & konsonan
                const presence = this.createBiquadFilter();
                presence.type = 'peaking';
                presence.frequency.value = 3500;
                presence.Q.value = 1.1;
                presence.gain.value = 4.5;

                // Air / Brilliance 8.5kHz (+3.5 dB): hilangkan kesan terpendam
                const brilliance = this.createBiquadFilter();
                brilliance.type = 'highshelf';
                brilliance.frequency.value = 8500;
                brilliance.gain.value = 3.5;

                // Smooth Compressor: jaga suara tetap stabil & anti pecah
                const comp = this.createDynamicsCompressor();
                comp.threshold.value = -20;
                comp.knee.value = 18;
                comp.ratio.value = 3.5;
                comp.attack.value = 0.004;
                comp.release.value = 0.12;

                src.connect(hpf);
                hpf.connect(presence);
                presence.connect(brilliance);
                brilliance.connect(comp);

                // Alihkan metode connect() dari src agar otomatis melewati rantai penjernih vokal
                const origConnect = src.connect.bind(src);
                src.connect = function(dest, outIdx, inIdx) {
                    if (dest === hpf) return origConnect(dest, outIdx, inIdx);
                    return comp.connect(dest, outIdx, inIdx);
                };
            } catch (e) {}
            return src;
        };
        OrigAudioCtx._pkPatched = true;
    }
})();
