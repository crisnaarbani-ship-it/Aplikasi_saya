// =========================================================
// SISTEM PENYIMPAN PERMANEN TONE, EQ MUSIK & EQ MIC
// =========================================================
(function() {
    function showToast(msg) {
        let t = document.getElementById('pkSaveToast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'pkSaveToast';
            t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#00e676;color:#081018;padding:10px 18px;border-radius:99px;font-size:0.8rem;font-weight:800;z-index:9999;box-shadow:0 6px 20px rgba(0,230,118,0.4);transition:opacity 0.25s;';
            document.body.appendChild(t);
        }
        t.innerText = msg;
        t.style.opacity = '1';
        clearTimeout(t._timer);
        t._timer = setTimeout(() => { t.style.opacity = '0'; }, 2000);
    }

    // 1. Simpan Pengaturan Tab Tone (Semua Slider & Sakelar)
    function saveAllTone() {
        const ids = ['masterVol', 'musicVol', 'micVol', 'stereoBalance', 'micEcho', 'micEchoTime', 'micReverb', 'toneSubBass', 'toneBass', 'toneMid', 'toneTreble', 'tonePresence'];
        const data = {};
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (el) data[id] = el.value;
        });
        const loud = document.getElementById('toggleLoudness');
        if (loud) data.toggleLoudness = loud.checked;
        localStorage.setItem('pk_full_tone_v2', JSON.stringify(data));
        showToast('✓ Pengaturan Tone Tersimpan');
    }

    // 2. Simpan Pengaturan EQ Musik & EQ Mic (Semua Slider 15-Band, Pitch, Vocal Remover & Noise Cancelling)
    function saveAllEqualizer() {
        const musicBands = Array.from(document.querySelectorAll('#musicEqContainer input[type="range"], #eqSliders input[type="range"]')).map(el => el.value);
        const micBands = Array.from(document.querySelectorAll('#micEqContainer input[type="range"], #micEqSliders input[type="range"]')).map(el => el.value);

        const extraIds = ['musicPitchSlider', 'micPitchSlider', 'vocalRemoverLevel', 'ncMusicLevel', 'ncMicLevel'];
        const extras = {};
        extraIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) extras[id] = el.value;
        });

        const toggles = ['toggleVocalRemover', 'toggleNcMusic', 'toggleNcMic'];
        const toggleStates = {};
        toggles.forEach(id => {
            const el = document.getElementById(id);
            if (el) toggleStates[id] = el.checked;
        });

        localStorage.setItem('pk_full_eq_v2', JSON.stringify({ musicBands, micBands, extras, toggleStates }));
        showToast('✓ Pengaturan Equalizer Musik & Mic Tersimpan');
    }

    // Muat Ulang Pengaturan Saat Aplikasi Dibuka
    function loadSavedStudioSettings() {
        try {
            const toneData = JSON.parse(localStorage.getItem('pk_full_tone_v2') || 'null');
            if (toneData) {
                Object.entries(toneData).forEach(([id, val]) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    if (el.type === 'checkbox') {
                        el.checked = !!val;
                        el.dispatchEvent(new Event('change'));
                    } else {
                        el.value = val;
                        el.dispatchEvent(new Event('input'));
                    }
                });
            }

            const eqData = JSON.parse(localStorage.getItem('pk_full_eq_v2') || 'null');
            if (eqData) {
                const mSliders = document.querySelectorAll('#musicEqContainer input[type="range"], #eqSliders input[type="range"]');
                (eqData.musicBands || []).forEach((v, i) => {
                    if (mSliders[i]) { mSliders[i].value = v; mSliders[i].dispatchEvent(new Event('input')); }
                });
                const micSliders = document.querySelectorAll('#micEqContainer input[type="range"], #micEqSliders input[type="range"]');
                (eqData.micBands || []).forEach((v, i) => {
                    if (micSliders[i]) { micSliders[i].value = v; micSliders[i].dispatchEvent(new Event('input')); }
                });
                Object.entries(eqData.extras || {}).forEach(([id, v]) => {
                    const el = document.getElementById(id);
                    if (el) { el.value = v; el.dispatchEvent(new Event('input')); }
                });
                Object.entries(eqData.toggleStates || {}).forEach(([id, v]) => {
                    const el = document.getElementById(id);
                    if (el) { el.checked = !!v; el.dispatchEvent(new Event('change')); }
                });
            }
        } catch (e) {}
    }

    // Pasang Delegasi Klik untuk Semua Tombol Simpan di Tone & Equalizer
    document.addEventListener('click', (e) => {
        const toneBtn = e.target.closest('#btnSaveTone');
        if (toneBtn) {
            e.preventDefault();
            saveAllTone();
            return;
        }
        const eqBtn = e.target.closest('#btnSaveEq, #btnSaveMicEq, .btn-save-mini');
        if (eqBtn) {
            e.preventDefault();
            saveAllEqualizer();
        }
    });

    window.addEventListener('DOMContentLoaded', () => {
        setTimeout(loadSavedStudioSettings, 450);
    });
})();
