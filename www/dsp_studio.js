// =========================================================
// DSP STUDIO PROKARAOKE: PRESET EQ, VOCAL REMOVER 100%, PITCH & DUAL NC
// =========================================================

window.switchEqMode = function(mode) {
    activeEqTab = mode;
    const pMus = document.getElementById('panelEqMusic');
    const pMic = document.getElementById('panelEqMic');
    if (pMus) pMus.style.display = mode === 'music' ? 'block' : 'none';
    if (pMic) pMic.style.display = mode === 'mic' ? 'block' : 'none';
    document.getElementById('btnModeEqMusic').classList.toggle('active', mode === 'music');
    document.getElementById('btnModeEqMic').classList.toggle('active', mode === 'mic');
};

const EQ_PRESETS = {
    music: {
        flat:    new Array(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
        pop:     new Array(-1, 1, 3, 4, 3, 0, -1, -1, 1, 2, 3, 4, 4, 3, 2),
        dangdut: new Array(7, 8, 6, 3, 0, -2, -1, 1, 2, 3, 5, 6, 5, 4, 3),
        rock:    new Array(5, 4, 3, 1, -2, -2, -1, 1, 2, 3, 4, 5, 6, 5, 4),
        bass:    new Array(9, 8, 7, 5, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0),
        jazz:    new Array(3, 2, 1, 2, -1, -2, 0, 1, 2, 3, 2, 3, 4, 3, 2)
    },
    mic: {
        flat:   new Array(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0),
        vocal:  new Array(-5, -4, -3, -1, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0),
        warm:   new Array(2, 3, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, -1, -2),
        hall:   new Array(1, 2, 1, 0, -1, 0, 2, 3, 4, 4, 5, 4, 3, 2, 1),
        bright: new Array(-4, -3, -2, 0, 0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4)
    }
};

window.applyEqPreset = function(type, presetName, btnEl) {
    const vals = (EQ_PRESETS[type] && EQ_PRESETS[type][presetName]) || EQ_PRESETS.music.flat;
    const groupId = type === 'music' ? '#musicPresetGroup .preset-chip' : '#micPresetGroup .preset-chip';
    document.querySelectorAll(groupId).forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');

    document.querySelectorAll('input[data-type="' + type + '"]').forEach((s, i) => {
        if (vals[i] !== undefined) {
            s.value = vals[i];
            s.dispatchEvent(new Event('input'));
        }
    });
};

// VOCAL REMOVER HYBRID (Stereo L-R + Multi-Notch Vocal Formant Cut untuk Lagu Mono/Menyatu)
let vrConnected = false, vrDryGain = null, vrCancelGain = null, vrSubBassGain = null, vrAirTrebleGain = null;
let vrNotch1 = null, vrNotch2 = null, vrNotch3 = null;

function buildVocalRemoverGraph() {
    if (vrConnected || !audioCtx || !musicSourceNode || !musicEqFilters.length) return;
    try {
        musicSourceNode.disconnect();

        // Filter Notch Tajam Khusus Frekuensi Pita Suara Manusia (untuk lagu mono / vokal menyatu)
        vrNotch1 = audioCtx.createBiquadFilter(); vrNotch1.type = "peaking"; vrNotch1.frequency.value = 850;  vrNotch1.Q.value = 2.2; vrNotch1.gain.value = 0;
        vrNotch2 = audioCtx.createBiquadFilter(); vrNotch2.type = "peaking"; vrNotch2.frequency.value = 1650; vrNotch2.Q.value = 2.4; vrNotch2.gain.value = 0;
        vrNotch3 = audioCtx.createBiquadFilter(); vrNotch3.type = "peaking"; vrNotch3.frequency.value = 2850; vrNotch3.Q.value = 2.6; vrNotch3.gain.value = 0;

        const vrOutBus = audioCtx.createGain();
        vrOutBus.connect(vrNotch1);
        vrNotch1.connect(vrNotch2);
        vrNotch2.connect(vrNotch3);
        vrNotch3.connect(musicEqFilters[0]);

        // 1. Jalur Stereo Asli (Dry)
        vrDryGain = audioCtx.createGain();
        vrDryGain.gain.value = 1.0;
        musicSourceNode.connect(vrDryGain);
        vrDryGain.connect(vrOutBus);

        // 2. Jalur Zero-Phase L-R & R-L (Menghapus vokal tengah pada lagu stereo)
        const splitter = audioCtx.createChannelSplitter(2);
        const merger = audioCtx.createChannelMerger(2);
        const invR = audioCtx.createGain(); invR.gain.value = -1.0;
        const invL = audioCtx.createGain(); invL.gain.value = -1.0;

        musicSourceNode.connect(splitter);
        splitter.connect(merger, 0, 0);
        splitter.connect(invR, 1);
        invR.connect(merger, 0, 0);

        splitter.connect(merger, 1, 1);
        splitter.connect(invL, 0);
        invL.connect(merger, 0, 1);

        vrCancelGain = audioCtx.createGain();
        vrCancelGain.gain.value = 0.0;
        merger.connect(vrCancelGain);
        vrCancelGain.connect(vrOutBus);

        // 3. Pemulih Bass (< 160Hz)
        const subLp = audioCtx.createBiquadFilter();
        subLp.type = "lowpass"; subLp.frequency.value = 160;
        vrSubBassGain = audioCtx.createGain(); vrSubBassGain.gain.value = 0.0;
        musicSourceNode.connect(subLp);
        subLp.connect(vrSubBassGain);
        vrSubBassGain.connect(vrOutBus);

        // 4. Pemulih Treble/Simbal (> 5000Hz)
        const airHp = audioCtx.createBiquadFilter();
        airHp.type = "highpass"; airHp.frequency.value = 5000;
        vrAirTrebleGain = audioCtx.createGain(); vrAirTrebleGain.gain.value = 0.0;
        musicSourceNode.connect(airHp);
        airHp.connect(vrAirTrebleGain);
        vrAirTrebleGain.connect(vrOutBus);

        vrConnected = true;
    } catch (e) {}
}

function updateVocalRemover() {
    const isOn = document.getElementById("toggleVocalRemover").checked;
    const lvl = parseInt(document.getElementById("vocalRemoverLevel").value, 10);
    document.getElementById("valVocalRem").innerText = isOn ? lvl + "%" : "OFF";

    buildVocalRemoverGraph();
    if (vrDryGain && vrCancelGain && vrNotch1) {
        if (!isOn || lvl === 0) {
            vrDryGain.gain.value = 1.0;
            vrCancelGain.gain.value = 0.0;
            vrSubBassGain.gain.value = 0.0;
            vrAirTrebleGain.gain.value = 0.0;
            vrNotch1.gain.value = 0;
            vrNotch2.gain.value = 0;
            vrNotch3.gain.value = 0;
        } else {
            const ratio = lvl / 100.0;
            // Sisakan sedikit dry (0.18) agar lagu mono tidak hening total, lalu potong habis formant vokalnya
            vrDryGain.gain.value = Math.max(0.18, 1.0 - (ratio * 0.82));
            vrCancelGain.gain.value = ratio * 1.1;
            vrSubBassGain.gain.value = ratio * 0.85;
            vrAirTrebleGain.gain.value = ratio * 0.85;
            // Pangkas frekuensi vokal hingga -24dB
            vrNotch1.gain.value = -22 * ratio;
            vrNotch2.gain.value = -26 * ratio;
            vrNotch3.gain.value = -20 * ratio;
        }
    }
}

document.getElementById("toggleVocalRemover").addEventListener("change", updateVocalRemover);
document.getElementById("vocalRemoverLevel").addEventListener("input", updateVocalRemover);

// PITCH CONTROL MUSIK (-6 s/d +6 Semitone)
function updateMusicPitch() {
    const semi = parseInt(document.getElementById('musicPitchSlider').value, 10);
    document.getElementById('valPitchMusic').innerText = (semi > 0 ? '+' : '') + semi;
    if (mediaElement) {
        mediaElement.preservesPitch = false;
        mediaElement.mozPreservesPitch = false;
        mediaElement.webkitPreservesPitch = false;
        mediaElement.playbackRate = Math.pow(2, semi / 12);
    }
}
window.resetPitchMusic = function() {
    document.getElementById('musicPitchSlider').value = 0;
    updateMusicPitch();
};
document.getElementById('musicPitchSlider').addEventListener('input', updateMusicPitch);

// PITCH CONTROL MIC (Real-Time Vocal Pitch Shifter via Dual-Delay Sawtooth Modulation)
let micPitchNode = null, micPitchGain = null, micDryPitchGain = null;
function updateMicPitch() {
    const semi = parseInt(document.getElementById('micPitchSlider').value, 10);
    document.getElementById('valPitchMic').innerText = (semi > 0 ? '+' : '') + semi;
    if (!audioCtx || !micGain || !micMasterMute) return;

    if (semi === 0) {
        if (micPitchGain) micPitchGain.gain.value = 0;
        if (micDryPitchGain) micDryPitchGain.gain.value = 1;
        return;
    }

    if (!micPitchNode) {
        try {
            const delayA = audioCtx.createDelay(0.1);
            const delayB = audioCtx.createDelay(0.1);
            delayA.delayTime.value = 0.025;
            delayB.delayTime.value = 0.050;
            const lfo = audioCtx.createOscillator();
            lfo.type = 'sawtooth';
            lfo.frequency.value = Math.abs(semi) * 3.5;
            const lfoGain = audioCtx.createGain();
            lfoGain.gain.value = semi > 0 ? -0.012 : 0.012;

            lfo.connect(lfoGain);
            lfoGain.connect(delayA.delayTime);
            lfo.start();

            micDryPitchGain = audioCtx.createGain();
            micPitchGain = audioCtx.createGain();
            micGain.disconnect(micMasterMute);
            micGain.connect(micDryPitchGain);
            micDryPitchGain.connect(micMasterMute);

            micGain.connect(delayA);
            delayA.connect(micPitchGain);
            micPitchGain.connect(micMasterMute);
            micPitchNode = lfo;
        } catch (e) {}
    }
    if (micPitchNode) {
        micPitchNode.frequency.value = Math.abs(semi) * 3.5;
        if (micDryPitchGain) micDryPitchGain.gain.value = 0.15;
        if (micPitchGain) micPitchGain.gain.value = 1.0;
    }
}
window.resetPitchMic = function() {
    document.getElementById('micPitchSlider').value = 0;
    updateMicPitch();
};
document.getElementById('micPitchSlider').addEventListener('input', updateMicPitch);

// NOISE CANCELLING TERPISAH (High-Pass Hum Cut + Low-Pass Hiss Cut Aktif)
let musHp = null, musLp = null, micHp = null, micLp = null;

function updateMusicNoiseCancel() {
    const isOn = document.getElementById('toggleNcMusic').checked;
    const lvl = parseInt(document.getElementById('ncMusicLevel').value, 10);
    document.getElementById('valNcMusic').innerText = isOn ? lvl + '%' : 'OFF';

    if (audioCtx && musicGain && bassFilter) {
        if (!musHp || !musLp) {
            musHp = audioCtx.createBiquadFilter(); musHp.type = 'highpass';
            musLp = audioCtx.createBiquadFilter(); musLp.type = 'lowpass'; musLp.Q.value = 0.8;
            try {
                musicGain.disconnect(bassFilter);
                musicGain.connect(musHp);
                musHp.connect(musLp);
                musLp.connect(bassFilter);
            } catch (e) {}
        }
        musHp.frequency.value = isOn ? 20 + (lvl * 0.6) : 10;
        musLp.frequency.value = isOn ? Math.max(3200, 18000 - (lvl * 145)) : 22000;
    }
}

function updateMicNoiseCancel() {
    const isOn = document.getElementById('toggleNcMic').checked;
    const lvl = parseInt(document.getElementById('ncMicLevel').value, 10);
    document.getElementById('valNcMic').innerText = isOn ? lvl + '%' : 'OFF';

    if (audioCtx && micGain && micMasterMute) {
        if (!micHp || !micLp) {
            micHp = audioCtx.createBiquadFilter(); micHp.type = 'highpass';
            micLp = audioCtx.createBiquadFilter(); micLp.type = 'lowpass'; micLp.Q.value = 0.9;
            try {
                micGain.disconnect(micMasterMute);
                micGain.connect(micHp);
                micHp.connect(micLp);
                micLp.connect(micMasterMute);
            } catch (e) {}
        }
        // Potong dengung rendah (<120Hz) & desis tinggi (>3500Hz) secara nyata saat digeser
        micHp.frequency.value = isOn ? 40 + (lvl * 1.1) : 20;
        micLp.frequency.value = isOn ? Math.max(2800, 15000 - (lvl * 120)) : 22000;
    }
}

document.getElementById('toggleNcMusic').addEventListener('change', updateMusicNoiseCancel);
document.getElementById('ncMusicLevel').addEventListener('input', updateMusicNoiseCancel);
document.getElementById('toggleNcMic').addEventListener('change', updateMicNoiseCancel);
document.getElementById('ncMicLevel').addEventListener('input', updateMicNoiseCancel);

mediaElement.addEventListener('play', () => {
    setTimeout(() => { updateVocalRemover(); updateMusicNoiseCancel(); updateMusicPitch(); }, 180);
});
document.getElementById('btnMicToggle').addEventListener('click', () => {
    setTimeout(() => { micHp = null; micLp = null; micPitchNode = null; updateMicNoiseCancel(); updateMicPitch(); }, 480);
});

const origSaveEq = window.saveEqSettings;
window.saveEqSettings = function() {
    if (origSaveEq) origSaveEq();
    localStorage.setItem('pk_dsp_extra', JSON.stringify({
        vrOn: document.getElementById('toggleVocalRemover').checked,
        vrLvl: document.getElementById('vocalRemoverLevel').value,
        pitchMus: document.getElementById('musicPitchSlider').value,
        pitchMic: document.getElementById('micPitchSlider').value,
        ncMusOn: document.getElementById('toggleNcMusic').checked,
        ncMusLvl: document.getElementById('ncMusicLevel').value,
        ncMicOn: document.getElementById('toggleNcMic').checked,
        ncMicLvl: document.getElementById('ncMicLevel').value
    }));
};

window.addEventListener('DOMContentLoaded', () => {
    const saved = JSON.parse(localStorage.getItem('pk_dsp_extra') || 'null');
    if (saved) {
        document.getElementById('toggleVocalRemover').checked = !!saved.vrOn;
        document.getElementById('vocalRemoverLevel').value = saved.vrLvl || 100;
        document.getElementById('musicPitchSlider').value = saved.pitchMus || 0;
        document.getElementById('micPitchSlider').value = saved.pitchMic || 0;
        document.getElementById('toggleNcMusic').checked = saved.ncMusOn !== false;
        document.getElementById('ncMusicLevel').value = saved.ncMusLvl || 40;
        document.getElementById('toggleNcMic').checked = saved.ncMicOn !== false;
        document.getElementById('ncMicLevel').value = saved.ncMicLvl || 60;
        document.getElementById('valVocalRem').innerText = saved.vrOn ? (saved.vrLvl || 100) + '%' : 'OFF';
        document.getElementById('valPitchMusic').innerText = (saved.pitchMus > 0 ? '+' : '') + (saved.pitchMus || 0);
        document.getElementById('valPitchMic').innerText = (saved.pitchMic > 0 ? '+' : '') + (saved.pitchMic || 0);
        document.getElementById('valNcMusic').innerText = saved.ncMusOn !== false ? (saved.ncMusLvl || 40) + '%' : 'OFF';
        document.getElementById('valNcMic').innerText = saved.ncMicOn !== false ? (saved.ncMicLvl || 60) + '%' : 'OFF';
    }
});

// =========================================================
// DETEKSI OTOMATIS INPUT MIKROFON TERSAMBUNG (ANDROID + WEB)
// =========================================================
let selectedMicDeviceId = null;

window.refreshDetectedMics = async function() {
    const container = document.getElementById('micRouteGroup');
    if (!container) return;

    let detectedList = [];

    // 1. Baca daftar perangkat input hardware asli dari Android
    if (window.AndroidAudio && window.AndroidAudio.getConnectedMics) {
        try {
            detectedList = JSON.parse(window.AndroidAudio.getConnectedMics() || '[]');
        } catch (e) {}
    }

    // 2. Fallback / tambahan dari Web Audio enumerateDevices jika berjalan di browser
    if (detectedList.length === 0 && navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
        try {
            const devs = await navigator.mediaDevices.enumerateDevices();
            devs.filter(d => d.kind === 'audioinput').forEach((d, idx) => {
                const lbl = d.label || ('Mikrofon ' + (idx + 1));
                const rt = /bluetooth|sco|bt/i.test(lbl) ? 'bt' : (/wired|headset|usb|jack/i.test(lbl) ? 'jack' : 'hp');
                detectedList.push({ id: d.deviceId, route: rt, name: lbl });
            });
        } catch (e) {}
    }

    if (detectedList.length === 0) {
        detectedList = [{ id: 0, route: 'hp', name: 'Mic HP Internal' }];
    }

    // Hapus duplikat nama yang sama
    const uniqueMics = [];
    const seen = new Set();
    detectedList.forEach(item => {
        const key = item.route + '_' + item.name;
        if (!seen.has(key)) { seen.add(key); uniqueMics.push(item); }
    });

    container.innerHTML = '';
    uniqueMics.forEach((mic, idx) => {
        const isSelected = (selectedMicDeviceId !== null && selectedMicDeviceId === mic.id) ||
                           (selectedMicDeviceId === null && mic.route === selectedMicRoute);
        const typeDesc = mic.route === 'bt' ? 'Bluetooth Tersambung' : (mic.route === 'jack' ? 'Kabel / USB Tercolok' : 'Internal Perangkat');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'route-card' + (isSelected ? ' active' : '');
        btn.innerHTML = '<span class="r-title">' + mic.name + '</span><span class="r-sub">' + typeDesc + '</span>';

        btn.onclick = async () => {
            document.querySelectorAll('#micRouteGroup .route-card').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedMicDeviceId = mic.id;
            selectedMicRoute = mic.route;

            const statusEl = document.getElementById('routeStatusInfo');
            if (statusEl) statusEl.innerText = 'Aktif: ' + mic.name + ' -> Output ' + selectedOutRoute.toUpperCase();

            if (window.AndroidAudio) {
                if (typeof mic.id === 'number' && window.AndroidAudio.selectMicByDeviceId) {
                    window.AndroidAudio.selectMicByDeviceId(mic.id, mic.route);
                } else if (mic.route === 'hp' && window.AndroidAudio.setInputMicHP) {
                    window.AndroidAudio.setInputMicHP();
                } else if (mic.route === 'jack' && window.AndroidAudio.setInputMicJack) {
                    window.AndroidAudio.setInputMicJack();
                } else if (mic.route === 'bt' && window.AndroidAudio.setInputMicBluetooth) {
                    window.AndroidAudio.setInputMicBluetooth();
                }
            }

            if (isMicActive) {
                await stopMicCompletely();
                await new Promise(r => setTimeout(r, 200));
                await startMic();
            }
        };
        container.appendChild(btn);
    });
};

window.addEventListener('DOMContentLoaded', () => {
    setTimeout(window.refreshDetectedMics, 500);
});

// =========================================================
// DETEKSI OTOMATIS & PENGUNCIAN EKSKLUSIF OUTPUT AUDIO
// =========================================================
let selectedOutDeviceId = null;

window.refreshDetectedOutputs = function() {
    const container = document.getElementById('outRouteGroup');
    if (!container) return;

    let detectedOuts = [];
    if (window.AndroidAudio && window.AndroidAudio.getConnectedOutputs) {
        try {
            detectedOuts = JSON.parse(window.AndroidAudio.getConnectedOutputs() || '[]');
        } catch (e) {}
    }

    if (detectedOuts.length === 0) {
        detectedOuts = [
            { id: 1, route: 'bt', name: 'Bluetooth' },
            { id: 2, route: 'jack', name: 'Jack Kabel' },
            { id: 3, route: 'speaker', name: 'Speaker HP' }
        ];
    }

    const uniqueOuts = [];
    const seen = new Set();
    detectedOuts.forEach(item => {
        const key = item.route + '_' + item.name;
        if (!seen.has(key)) { seen.add(key); uniqueOuts.push(item); }
    });

    container.innerHTML = '';
    uniqueOuts.forEach(outDev => {
        const isSelected = (selectedOutDeviceId !== null && selectedOutDeviceId === outDev.id) ||
                           (selectedOutDeviceId === null && outDev.route === selectedOutRoute);
        const desc = outDev.route === 'bt' ? 'Bluetooth Tersambung' : (outDev.route === 'jack' ? 'AUX / Kabel Tercolok' : 'Speaker Perangkat');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'route-card' + (isSelected ? ' active' : '');
        btn.innerHTML = '<span class="r-title">' + outDev.name + '</span><span class="r-sub">' + desc + '</span>';

        btn.onclick = async () => {
            document.querySelectorAll('#outRouteGroup .route-card').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedOutDeviceId = outDev.id;
            selectedOutRoute = outDev.route;

            const statusEl = document.getElementById('routeStatusInfo');
            if (statusEl) statusEl.innerText = 'Aktif: Mic ' + selectedMicRoute.toUpperCase() + ' -> ' + outDev.name;

            if (window.AndroidAudio && window.AndroidAudio.selectOutputByDeviceId) {
                window.AndroidAudio.selectOutputByDeviceId(outDev.id, outDev.route);
            }

            if (isMicActive) {
                await stopMicCompletely();
                await new Promise(r => setTimeout(r, 200));
                await startMic();
            }
        };
        container.appendChild(btn);
    });
};

window.addEventListener('DOMContentLoaded', () => {
    setTimeout(window.refreshDetectedOutputs, 600);
});

// =========================================================
// JEMBATAN NATIVE AUDIORECORD + AUDIOTRACK (ANTI-BAJAK WEBVIEW)
// =========================================================
function syncNativeMicParams() {
    if (!window.AndroidAudio || !window.AndroidAudio.updateNativeMicParams) return;
    const vol = parseFloat(document.getElementById('micVol')?.value || 0.8);
    const echo = parseFloat(document.getElementById('micEcho')?.value || 0);
    const ncOn = document.getElementById('toggleNcMic')?.checked !== false;
    const ncLvl = parseInt(document.getElementById('ncMicLevel')?.value || 60, 10) / 100.0;
    window.AndroidAudio.updateNativeMicParams(vol, echo, ncOn, ncLvl);
}

['micVol', 'micEcho', 'ncMicLevel'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', syncNativeMicParams);
});
const ncMicCb = document.getElementById('toggleNcMic');
if (ncMicCb) ncMicCb.addEventListener('change', syncNativeMicParams);

// Ganti fungsi startMic & stopMicCompletely agar memakai NativeMicEngine di Android
if (window.AndroidAudio && window.AndroidAudio.startNativeMic) {
    stopMicCompletely = async function() {
        isMicActive = false;
        updateMicUI(false);
        window.AndroidAudio.stopNativeMic();
    };

    startMic = async function() {
        if (isMicBusy) return;
        isMicBusy = true;
        try {
            initAudioEngine();
            if (audioCtx && audioCtx.state === 'suspended') await audioCtx.resume();
            isMicActive = true;
            syncSystemServices();
            const vol = parseFloat(document.getElementById('micVol')?.value || 0.8);
            const echo = parseFloat(document.getElementById('micEcho')?.value || 0);
            const ncOn = document.getElementById('toggleNcMic')?.checked !== false;
            const ncLvl = parseInt(document.getElementById('ncMicLevel')?.value || 60, 10) / 100.0;
            window.AndroidAudio.startNativeMic(vol, echo, ncOn, ncLvl);
            updateMicUI(true);
        } catch (e) {
            await stopMicCompletely();
        } finally {
            isMicBusy = false;
        }
    };
}
