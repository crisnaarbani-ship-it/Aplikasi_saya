// =========================================================
// STUDIO TONE MIXER: MASTER, BALANCE, 5-BAND TONE, LOUDNESS & REVERB
// =========================================================
let toneChainBuilt = false;
let masterGainNode = null, pannerNode = null;
let subBassFilter = null, presenceFilter = null;
let loudBassFilter = null, loudTrebleFilter = null;

function buildStudioToneChain() {
    if (toneChainBuilt || !audioCtx || !trebleFilter) return;
    try {
        // Sisipkan Sub-Bass, Presence, Loudness, Stereo Panner, dan Master Gain setelah trebleFilter
        subBassFilter = audioCtx.createBiquadFilter();
        subBassFilter.type = 'lowshelf';
        subBassFilter.frequency.value = 60;
        subBassFilter.gain.value = parseFloat(document.getElementById('toneSubBass')?.value || 0);

        presenceFilter = audioCtx.createBiquadFilter();
        presenceFilter.type = 'peaking';
        presenceFilter.frequency.value = 4500;
        presenceFilter.Q.value = 1.2;
        presenceFilter.gain.value = parseFloat(document.getElementById('tonePresence')?.value || 0);

        loudBassFilter = audioCtx.createBiquadFilter();
        loudBassFilter.type = 'lowshelf';
        loudBassFilter.frequency.value = 100;
        loudBassFilter.gain.value = 0;

        loudTrebleFilter = audioCtx.createBiquadFilter();
        loudTrebleFilter.type = 'highshelf';
        loudTrebleFilter.frequency.value = 8000;
        loudTrebleFilter.gain.value = 0;

        pannerNode = audioCtx.createStereoPanner();
        pannerNode.pan.value = parseFloat(document.getElementById('stereoBalance')?.value || 0);

        masterGainNode = audioCtx.createGain();
        masterGainNode.gain.value = parseFloat(document.getElementById('masterVol')?.value || 1);

        trebleFilter.disconnect();
        trebleFilter.connect(subBassFilter);
        subBassFilter.connect(presenceFilter);
        presenceFilter.connect(loudBassFilter);
        loudBassFilter.connect(loudTrebleFilter);
        loudTrebleFilter.connect(pannerNode);
        pannerNode.connect(masterGainNode);
        masterGainNode.connect(audioCtx.destination);

        if (typeof analyserNode !== 'undefined' && analyserNode) {
            masterGainNode.connect(analyserNode);
        }

        toneChainBuilt = true;
        applyLoudnessBoost();
    } catch (e) {}
}

function applyLoudnessBoost() {
    const isOn = document.getElementById('toggleLoudness')?.checked;
    if (loudBassFilter && loudTrebleFilter) {
        loudBassFilter.gain.value = isOn ? 6.5 : 0;
        loudTrebleFilter.gain.value = isOn ? 5.0 : 0;
    }
}

document.getElementById('masterVol')?.addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    document.getElementById('valMasterVol').innerText = Math.round(v * 100) + '%';
    buildStudioToneChain();
    if (masterGainNode) masterGainNode.gain.value = v;
});

document.getElementById('stereoBalance')?.addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    const lbl = v === 0 ? 'Center' : (v < 0 ? 'L ' + Math.round(Math.abs(v) * 100) + '%' : 'R ' + Math.round(v * 100) + '%');
    document.getElementById('valBalance').innerText = lbl;
    buildStudioToneChain();
    if (pannerNode) pannerNode.pan.value = v;
});

document.getElementById('toneSubBass')?.addEventListener('input', (e) => {
    document.getElementById('valSubBass').innerText = e.target.value + ' dB';
    buildStudioToneChain();
    if (subBassFilter) subBassFilter.gain.value = parseFloat(e.target.value);
});

document.getElementById('tonePresence')?.addEventListener('input', (e) => {
    document.getElementById('valPresence').innerText = e.target.value + ' dB';
    buildStudioToneChain();
    if (presenceFilter) presenceFilter.gain.value = parseFloat(e.target.value);
});

document.getElementById('toggleLoudness')?.addEventListener('change', () => {
    buildStudioToneChain();
    applyLoudnessBoost();
});

// Echo Delay Time & Reverb Ruangan
let reverbConvolver = null, reverbWetGain = null;

function buildReverbBuffer(ctx) {
    const rate = ctx.sampleRate;
    const len = rate * 1.6; // Gema ruangan 1.6 detik
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
        }
    }
    return impulse;
}

function updateReverbHall() {
    const lvl = parseInt(document.getElementById('micReverb')?.value || 0, 10);
    document.getElementById('valReverb').innerText = lvl + '%';

    if (audioCtx && micGain && micMasterMute) {
        if (!reverbConvolver) {
            try {
                reverbConvolver = audioCtx.createConvolver();
                reverbConvolver.buffer = buildReverbBuffer(audioCtx);
                reverbWetGain = audioCtx.createGain();
                reverbWetGain.gain.value = 0;
                micGain.connect(reverbConvolver);
                reverbConvolver.connect(reverbWetGain);
                reverbWetGain.connect(micMasterMute);
            } catch (e) {}
        }
        if (reverbWetGain) {
            reverbWetGain.gain.value = (lvl / 100) * 0.75;
        }
    }
}

document.getElementById('micEchoTime')?.addEventListener('input', (e) => {
    const t = parseFloat(e.target.value);
    document.getElementById('valEchoTime').innerText = Math.round(t * 1000) + ' ms';
    if (typeof delayNode !== 'undefined' && delayNode) {
        delayNode.delayTime.value = t;
    }
});

document.getElementById('micReverb')?.addEventListener('input', updateReverbHall);

window.resetAllToneControls = function() {
    const defaults = {
        toneSubBass: 0, toneBass: 0, toneMid: 0, toneTreble: 0, tonePresence: 0,
        stereoBalance: 0, micEcho: 0, micEchoTime: 0.22, micReverb: 0
    };
    Object.entries(defaults).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) { el.value = val; el.dispatchEvent(new Event('input')); }
    });
    const loud = document.getElementById('toggleLoudness');
    if (loud) { loud.checked = false; loud.dispatchEvent(new Event('change')); }
};

mediaElement.addEventListener('play', () => setTimeout(buildStudioToneChain, 150));

// Simpan & Muat pengaturan Tone lengkap
document.getElementById('btnSaveTone')?.addEventListener('click', () => {
    localStorage.setItem('pk_tone_pro_extra', JSON.stringify({
        masterVol: document.getElementById('masterVol').value,
        balance: document.getElementById('stereoBalance').value,
        echoTime: document.getElementById('micEchoTime').value,
        reverb: document.getElementById('micReverb').value,
        subBass: document.getElementById('toneSubBass').value,
        presence: document.getElementById('tonePresence').value,
        loudness: document.getElementById('toggleLoudness').checked
    }));
});

window.addEventListener('DOMContentLoaded', () => {
    const saved = JSON.parse(localStorage.getItem('pk_tone_pro_extra') || 'null');
    if (saved) {
        const map = {
            masterVol: saved.masterVol, stereoBalance: saved.balance,
            micEchoTime: saved.echoTime, micReverb: saved.reverb,
            toneSubBass: saved.subBass, tonePresence: saved.presence
        };
        Object.entries(map).forEach(([id, val]) => {
            const el = document.getElementById(id);
            if (el && val !== undefined) { el.value = val; el.dispatchEvent(new Event('input')); }
        });
        const loud = document.getElementById('toggleLoudness');
        if (loud && saved.loudness !== undefined) {
            loud.checked = !!saved.loudness;
            applyLoudnessBoost();
        }
    }
});
