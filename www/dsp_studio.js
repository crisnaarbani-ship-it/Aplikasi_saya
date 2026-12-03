// =========================================================
// DSP STUDIO: VOCAL REMOVER, PITCH, PRESET EQ & DUAL NC
// =========================================================

// 1. Switch Panel EQ Musik & EQ Mic Lengkap
window.switchEqMode = function(mode) {
    activeEqTab = mode;
    document.getElementById('panelEqMusic').style.display = mode === 'music' ? 'block' : 'none';
    document.getElementById('panelEqMic').style.display = mode === 'mic' ? 'block' : 'none';
    document.getElementById('btnModeEqMusic').classList.toggle('active', mode === 'music');
    document.getElementById('btnModeEqMic').classList.toggle('active', mode === 'mic');
};

// 2. Preset Equalizer 15-Band (Musik & Mic)
const EQ_PRESETS = {
    music: {
        flat:,
        pop:     [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2, 3, 4, 4, 3, 2],
        dangdut: [6, 7, 5, 2, 0, -2, -1, 1, 2, 3, 5, 6, 5, 4, 3],
        rock:    [5, 4, 3, 1, -1, -2, -1, 1, 2, 3, 4, 5, 6, 5, 4],
        bass:,
        jazz:    [3, 2, 1, 2, -1, -2, 0, 1, 2, 3, 2, 3, 4, 3, 2]
    },
    mic: {
        flat:,
        vocal:  [-4, -3, -2, 0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0],
        warm:   [2, 3, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, -1, -2],
        hall:   [1, 2, 1, 0, -1, 0, 2, 3, 4, 4, 5, 4, 3, 2, 1],
        bright: [-3, -2, -1, 0, 0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4]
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

// 3. Vocal Remover (Center-Channel Stereo Phase Cancellation pada Musik)
let vrSplitter = null, vrMerger = null, vrGainL = null, vrGainR = null, vrInvL = null, vrInvR = null, vrDryGain = null, vrWetGain = null;

function setupVocalRemoverDSP() {
    if (!audioCtx || !musicSourceNode || !musicEqFilters.length || vrSplitter) return;
    try {
        musicSourceNode.disconnect();
        vrDryGain = audioCtx.createGain();
        vrWetGain = audioCtx.createGain();
        vrSplitter = audioCtx.createChannelSplitter(2);
        vrMerger = audioCtx.createChannelMerger(2);
        vrGainL = audioCtx.createGain(); vrGainR = audioCtx.createGain();
        vrInvL = audioCtx.createGain(); vrInvR = audioCtx.createGain();
        vrInvL.gain.value = -1; vrInvR.gain.value = -1;

        // Jalur Normal (Dry)
        musicSourceNode.connect(vrDryGain);
        vrDryGain.connect(musicEqFilters[0]);

        // Jalur Penghilang Vokal (L - R & R - L)
        musicSourceNode.connect(vrSplitter);
        vrSplitter.connect(vrGainL, 0);
        vrSplitter.connect(vrInvR, 1);
        vrGainL.connect(vrMerger, 0, 0);
        vrInvR.connect(vrMerger, 0, 0);

        vrSplitter.connect(vrGainR, 1);
        vrSplitter.connect(vrInvL, 0);
        vrGainR.connect(vrMerger, 0, 1);
        vrInvL.connect(vrMerger, 0, 1);

        vrMerger.connect(vrWetGain);
        vrWetGain.connect(musicEqFilters[0]);
    } catch (e) {}
}

function updateVocalRemover() {
    const isOn = document.getElementById('toggleVocalRemover').checked;
    const lvl = parseInt(document.getElementById('vocalRemoverLevel').value, 10);
    document.getElementById('valVocalRem').innerText = isOn ? lvl + '%' : 'OFF';

    setupVocalRemoverDSP();
    if (vrDryGain && vrWetGain) {
        const wet = isOn ? (lvl / 100) : 0;
        vrWetGain.gain.value = wet;
        vrDryGain.gain.value = 1 - (wet * 0.85);
    }
}

document.getElementById('toggleVocalRemover').addEventListener('change', updateVocalRemover);
document.getElementById('vocalRemoverLevel').addEventListener('input', updateVocalRemover);

// 4. Pitch Control Musik (-6 s/d +6 Semitone)
function updateMusicPitch() {
    const semi = parseInt(document.getElementById('musicPitchSlider').value, 10);
    document.getElementById('valPitchMusic').innerText = (semi > 0 ? '+' : '') + semi;
    if (mediaElement) {
        mediaElement.preservesPitch = false;
        mediaElement.mozPreservesPitch = false;
        mediaElement.webkitPreservesPitch = false;
        const rate = Math.pow(2, semi / 12);
        mediaElement.playbackRate = rate;
    }
}

window.resetPitchMusic = function() {
    const sl = document.getElementById('musicPitchSlider');
    sl.value = 0;
    updateMusicPitch();
};

document.getElementById('musicPitchSlider').addEventListener('input', updateMusicPitch);

// 5. Noise Cancelling Terpisah (Jalur Musik vs Jalur Mic)
let musicNcFilter = null, micNcFilter = null;

function updateMusicNoiseCancel() {
    const isOn = document.getElementById('toggleNcMusic').checked;
    const lvl = parseInt(document.getElementById('ncMusicLevel').value, 10);
    document.getElementById('valNcMusic').innerText = isOn ? lvl + '%' : 'OFF';

    if (audioCtx && musicGain && bassFilter) {
        if (!musicNcFilter) {
            musicNcFilter = audioCtx.createBiquadFilter();
            musicNcFilter.type = 'lowpass';
            musicNcFilter.Q.value = 0.7;
            try {
                musicGain.disconnect(bassFilter);
                musicGain.connect(musicNcFilter);
                musicNcFilter.connect(bassFilter);
            } catch (e) {}
        }
        musicNcFilter.frequency.value = isOn ? Math.max(4500, 18500 - (lvl * 130)) : 22000;
    }
}

function updateMicNoiseCancel() {
    const isOn = document.getElementById('toggleNcMic').checked;
    const lvl = parseInt(document.getElementById('ncMicLevel').value, 10);
    document.getElementById('valNcMic').innerText = isOn ? lvl + '%' : 'OFF';

    if (audioCtx && micGain && micMasterMute) {
        if (!micNcFilter) {
            micNcFilter = audioCtx.createBiquadFilter();
            micNcFilter.type = 'lowpass';
            micNcFilter.Q.value = 0.7;
            try {
                micGain.disconnect(micMasterMute);
                micGain.connect(micNcFilter);
                micNcFilter.connect(micMasterMute);
            } catch (e) {}
        }
        micNcFilter.frequency.value = isOn ? Math.max(3800, 16000 - (lvl * 115)) : 22000;
    }
}

document.getElementById('toggleNcMusic').addEventListener('change', updateMusicNoiseCancel);
document.getElementById('ncMusicLevel').addEventListener('input', updateMusicNoiseCancel);
document.getElementById('toggleNcMic').addEventListener('change', updateMicNoiseCancel);
document.getElementById('ncMicLevel').addEventListener('input', updateMicNoiseCancel);

// Pastikan filter DSP otomatis tersambung setiap lagu diputar atau mic dinyalakan
mediaElement.addEventListener('play', () => {
    setTimeout(() => { updateVocalRemover(); updateMusicNoiseCancel(); updateMusicPitch(); }, 150);
});
document.getElementById('btnMicToggle').addEventListener('click', () => {
    setTimeout(() => { micNcFilter = null; updateMicNoiseCancel(); }, 450);
});

// Simpan & Muat seluruh pengaturan DSP baru bersama tombol Simpan EQ
const origSaveEq = window.saveEqSettings;
window.saveEqSettings = function() {
    if (origSaveEq) origSaveEq();
    localStorage.setItem('pk_dsp_extra', JSON.stringify({
        vrOn: document.getElementById('toggleVocalRemover').checked,
        vrLvl: document.getElementById('vocalRemoverLevel').value,
        pitch: document.getElementById('musicPitchSlider').value,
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
        document.getElementById('vocalRemoverLevel').value = saved.vrLvl || 85;
        document.getElementById('musicPitchSlider').value = saved.pitch || 0;
        document.getElementById('toggleNcMusic').checked = saved.ncMusOn !== false;
        document.getElementById('ncMusicLevel').value = saved.ncMusLvl || 40;
        document.getElementById('toggleNcMic').checked = saved.ncMicOn !== false;
        document.getElementById('ncMicLevel').value = saved.ncMicLvl || 60;
        document.getElementById('valVocalRem').innerText = saved.vrOn ? (saved.vrLvl || 85) + '%' : 'OFF';
        document.getElementById('valPitchMusic').innerText = (saved.pitch > 0 ? '+' : '') + (saved.pitch || 0);
        document.getElementById('valNcMusic').innerText = saved.ncMusOn !== false ? (saved.ncMusLvl || 40) + '%' : 'OFF';
        document.getElementById('valNcMic').innerText = saved.ncMicOn !== false ? (saved.ncMicLvl || 60) + '%' : 'OFF';
    }
});
