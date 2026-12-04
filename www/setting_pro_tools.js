(function() {
    var icClock = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#00e5ff" stroke-width="2" style="vertical-align:-3px;margin-right:6px;"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>';
    var icDisc = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#ff4081" stroke-width="2" style="vertical-align:-3px;margin-right:6px;"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>';

    function mountModularTools() {
        var savedLat = parseInt(localStorage.getItem('pk_audio_latency_ms') || '0', 10);
        var savedFmt = localStorage.getItem('pk_rec_quality') || 'mp3-320';
        var savedAgc = localStorage.getItem('pk_rec_agc') !== 'false';

        // 1. KALIBRASI LATENSI AUDIO -> DI DALAM EQ MIC (#panelEqMic)
        var panelMic = document.getElementById('panelEqMic');
        if (panelMic && !document.getElementById('pkMicLatencyBox')) {
            var latBox = document.createElement('div');
            latBox.className = 'control-group'; latBox.id = 'pkMicLatencyBox'; latBox.style.marginTop = '12px';
            latBox.innerHTML =
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
                    '<h3 style="margin:0;">' + icClock + 'Kalibrasi Latensi Audio & Lirik</h3>' +
                    '<span id="pkLatBadge" class="status-pill active">' + savedLat + ' ms</span>' +
                '</div>' +
                '<span class="r-sub" style="display:block;margin-bottom:8px;">Selaraskan waktu vokal & lirik saat memakai kabel AUX atau Bluetooth</span>' +
                '<input type="range" id="sliderAudioLatency" min="0" max="250" step="5" value="' + savedLat + '" style="width:100%;">';
            panelMic.appendChild(latBox);

            window.PK_AUDIO_LATENCY_MS = savedLat;
            document.getElementById('sliderAudioLatency').oninput = function(e) {
                var val = parseInt(e.target.value, 10) || 0;
                window.PK_AUDIO_LATENCY_MS = val;
                localStorage.setItem('pk_audio_latency_ms', String(val));
                document.getElementById('pkLatBadge').innerText = val + ' ms';
            };
        }

        // 2. KUALITAS & FORMAT REKAMAN -> DI DALAM TAB REKAMAN (#tab-recorder)
        var recTab = document.getElementById('tab-recorder');
        if (recTab && !document.getElementById('pkRecQualityBox')) {
            var recBox = document.createElement('div');
            recBox.className = 'control-group'; recBox.id = 'pkRecQualityBox';
            recBox.innerHTML =
                '<h3>' + icDisc + 'Kualitas & Format Rekaman Studio</h3>' +
                '<div class="routing-grid" id="pkRecQualGrid" style="grid-template-columns:repeat(3,1fr);">' +
                    '<button type="button" class="route-card ' + (savedFmt === 'mp3-128' ? 'active' : '') + '" data-q="mp3-128"><span class="r-title" style="font-size:.73rem;">MP3 128k</span><span class="r-sub">Hemat Ukuran</span></button>' +
                    '<button type="button" class="route-card ' + (savedFmt === 'mp3-320' ? 'active' : '') + '" data-q="mp3-320"><span class="r-title" style="font-size:.73rem;">MP3 320k</span><span class="r-sub">Jernih Pro</span></button>' +
                    '<button type="button" class="route-card ' + (savedFmt === 'wav-48' ? 'active' : '') + '" data-q="wav-48"><span class="r-title" style="font-size:.73rem;">WAV 48kHz</span><span class="r-sub">Lossless HD</span></button>' +
                '</div>' +
                '<div class="switch-row" style="margin-top:8px;padding-bottom:2px;">' +
                    '<div class="switch-info"><span class="s-title">Auto-Gain Control (AGC)</span><span class="s-sub">Stabilkan volume vokal agar hasil rekaman tidak pecah</span></div>' +
                    '<label class="toggle-switch"><input type="checkbox" id="toggleRecAgc" ' + (savedAgc ? 'checked' : '') + '><span class="slider-round"></span></label>' +
                '</div>';

            var secondCard = recTab.querySelectorAll('.control-group')[1];
            if (secondCard) recTab.insertBefore(recBox, secondCard);
            else recTab.appendChild(recBox);

            window.PK_REC_QUALITY = savedFmt;
            window.PK_REC_AGC = savedAgc;
            document.getElementById('pkRecQualGrid').addEventListener('click', function(e) {
                var card = e.target.closest('.route-card'); if (!card) return;
                document.querySelectorAll('#pkRecQualGrid .route-card').forEach(function(c) { c.classList.remove('active'); });
                card.classList.add('active');
                window.PK_REC_QUALITY = card.dataset.q;
                localStorage.setItem('pk_rec_quality', window.PK_REC_QUALITY);
            });
            document.getElementById('toggleRecAgc').onchange = function(e) {
                window.PK_REC_AGC = !!e.target.checked;
                localStorage.setItem('pk_rec_agc', String(window.PK_REC_AGC));
            };
        }

        // 3. BACKUP & RESTORE + RESET PENGATURAN -> TETAP DI TAB SETTING (#tab-settings)
        var setTab = document.getElementById('tab-settings') || document.getElementById('tab-setting') || document.querySelectorAll('.tab-content')[1];
        if (setTab && !document.getElementById('pkSettingBackupResetBox')) {
            var icDb = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#ffd700" stroke-width="2" style="vertical-align:-3px;margin-right:6px;"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>';
            var icDown = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" style="vertical-align:-3px;margin-right:5px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
            var icUp = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" style="vertical-align:-3px;margin-right:5px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>';
            var icReset = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" style="vertical-align:-3px;margin-right:6px;"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>';

            // Hapus kotak backup lama jika ada agar tidak ganda
            var oldBk = document.getElementById('pkBkBox');
            if (oldBk) oldBk.remove();

            var srBox = document.createElement('div');
            srBox.id = 'pkSettingBackupResetBox';
            srBox.innerHTML =
                '<div class="control-group">' +
                    '<h3>' + icDb + 'Backup & Restore Pengaturan</h3>' +
                    '<span class="r-sub" style="display:block;margin-bottom:10px;">Simpan atau pulihkan seluruh racikan 15-Band EQ, Tone, Latensi, & Preset</span>' +
                    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                        '<button type="button" id="btnExportJsonMod" class="btn-reset" style="padding:10px;border-radius:10px;font-weight:800;color:#00e5ff;border-color:#00e5ff;display:flex;align-items:center;justify-content:center;">' + icDown + 'Ekspor JSON</button>' +
                        '<button type="button" id="btnImportJsonMod" class="btn-reset" style="padding:10px;border-radius:10px;font-weight:800;color:#e2e8f0;display:flex;align-items:center;justify-content:center;">' + icUp + 'Impor JSON</button>' +
                    '</div>' +
                    '<input type="file" id="inpImportJsonMod" accept=".json" hidden>' +
                '</div>' +

                '<div class="control-group" style="border-color:rgba(255,59,92,0.32);">' +
                    '<h3 style="color:#ff6b81;">' + icReset + 'Pemeliharaan & Reset Pengaturan</h3>' +
                    '<span class="r-sub" style="display:block;margin-bottom:10px;">Kembalikan seluruh EQ Musik, EQ Mic, Tone, dan latensi ke standar awal (0 dB)</span>' +
                    '<button type="button" id="btnSafeFactoryReset" style="width:100%;padding:10px;border-radius:10px;font-size:.78rem;font-weight:800;background:rgba(255,59,92,0.14);color:#ff4d6d;border:1px solid rgba(255,59,92,0.45);display:flex;align-items:center;justify-content:center;cursor:pointer;">' + icReset + 'Reset Semua Pengaturan ke Awal</button>' +
                '</div>';

            var anchor = document.getElementById('manualAppIdentityCard') || setTab.querySelector('.setting-footer-credit');
            if (anchor) setTab.insertBefore(srBox, anchor);
            else setTab.appendChild(srBox);

            document.getElementById('btnExportJsonMod').onclick = function() {
                var a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([JSON.stringify(localStorage)], { type: 'application/json' }));
                a.download = 'ProKaraoke_Backup_' + new Date().toISOString().slice(0, 10) + '.json';
                a.click();
            };
            document.getElementById('btnImportJsonMod').onclick = function() { document.getElementById('inpImportJsonMod').click(); };
            document.getElementById('inpImportJsonMod').onchange = function(e) {
                var f = e.target.files && e.target.files[0]; if (!f) return;
                var r = new FileReader();
                r.onload = function() {
                    try {
                        var obj = JSON.parse(r.result);
                        Object.keys(obj).forEach(function(k) { localStorage.setItem(k, obj[k]); });
                        location.reload();
                    } catch (err) { alert('File backup JSON tidak valid.'); }
                };
                r.readAsText(f);
            };
            document.getElementById('btnSafeFactoryReset').onclick = function() {
                if (confirm('Reset semua pengaturan EQ, Tone, Latensi, dan Preset ke posisi awal (0 dB)?')) {
                    localStorage.clear();
                    location.reload();
                }
            };
        }
    }

    mountModularTools();
    setTimeout(mountModularTools, 350);
    setTimeout(mountModularTools, 950);
})();

(function() {
    function injectRecQualityCard() {
        if (document.getElementById('pkRecQualityBox')) return;
        var panels = document.querySelectorAll('.tab-content');
        var recTab = document.getElementById('tab-recorder') || document.getElementById('tab-record') || panels[4];
        if (!recTab) return;

        var savedFmt = localStorage.getItem('pk_rec_quality') || 'mp3-320';
        var savedAgc = localStorage.getItem('pk_rec_agc') !== 'false';
        var icDisc = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#ff4081" stroke-width="2" style="vertical-align:-3px;margin-right:6px;"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>';

        var recBox = document.createElement('div');
        recBox.className = 'control-group'; recBox.id = 'pkRecQualityBox';
        recBox.innerHTML =
            '<h3>' + icDisc + 'Kualitas & Format Rekaman Studio</h3>' +
            '<div class="routing-grid" id="pkRecQualGrid" style="grid-template-columns:repeat(3,1fr);">' +
                '<button type="button" class="route-card ' + (savedFmt === 'mp3-128' ? 'active' : '') + '" data-q="mp3-128"><span class="r-title" style="font-size:.73rem;">MP3 128k</span><span class="r-sub">Hemat Ukuran</span></button>' +
                '<button type="button" class="route-card ' + (savedFmt === 'mp3-320' ? 'active' : '') + '" data-q="mp3-320"><span class="r-title" style="font-size:.73rem;">MP3 320k</span><span class="r-sub">Jernih Pro</span></button>' +
                '<button type="button" class="route-card ' + (savedFmt === 'wav-48' ? 'active' : '') + '" data-q="wav-48"><span class="r-title" style="font-size:.73rem;">WAV 48kHz</span><span class="r-sub">Lossless HD</span></button>' +
            '</div>' +
            '<div class="switch-row" style="margin-top:8px;padding-bottom:2px;">' +
                '<div class="switch-info"><span class="s-title">Auto-Gain Control (AGC)</span><span class="s-sub">Stabilkan volume vokal agar hasil rekaman tidak pecah</span></div>' +
                '<label class="toggle-switch"><input type="checkbox" id="toggleRecAgc" ' + (savedAgc ? 'checked' : '') + '><span class="slider-round"></span></label>' +
            '</div>';

        var cards = recTab.querySelectorAll('.control-group');
        if (cards.length >= 2) recTab.insertBefore(recBox, cards[1]);
        else recTab.appendChild(recBox);

        window.PK_REC_QUALITY = savedFmt;
        window.PK_REC_AGC = savedAgc;
        document.getElementById('pkRecQualGrid').addEventListener('click', function(e) {
            var card = e.target.closest('.route-card'); if (!card) return;
            document.querySelectorAll('#pkRecQualGrid .route-card').forEach(function(c) { c.classList.remove('active'); });
            card.classList.add('active');
            window.PK_REC_QUALITY = card.dataset.q;
            localStorage.setItem('pk_rec_quality', window.PK_REC_QUALITY);
        });
        document.getElementById('toggleRecAgc').onchange = function(e) {
            window.PK_REC_AGC = !!e.target.checked;
            localStorage.setItem('pk_rec_agc', String(window.PK_REC_AGC));
        };
    }

    injectRecQualityCard();
    setTimeout(injectRecQualityCard, 300);
    setTimeout(injectRecQualityCard, 800);
})();
