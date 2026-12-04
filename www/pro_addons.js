(function() {
    function toast(msg) {
        var t = document.getElementById('pkAddonToast');
        if (!t) {
            t = document.createElement('div');
            t.id = 'pkAddonToast';
            t.style.cssText = 'position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:#00e5ff;color:#051018;padding:8px 16px;border-radius:99px;font-size:.76rem;font-weight:800;z-index:99999;box-shadow:0 4px 16px rgba(0,229,255,.4);transition:opacity .25s;';
            document.body.appendChild(t);
        }
        t.innerText = msg; t.style.opacity = '1';
        clearTimeout(t._tm); t._tm = setTimeout(function() { t.style.opacity = '0'; }, 1800);
    }

    var libAct = document.querySelector('#tab-library .library-actions');
    if (libAct && !document.getElementById('btnImportFolder')) {
        libAct.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;';
        var btnF = document.createElement('button');
        btnF.id = 'btnImportFolder'; btnF.className = 'ctrl-btn';
        btnF.style.cssText = 'width:100%;height:40px;border-radius:9px;font-size:.78rem;font-weight:800;border-color:#00e5ff;color:#00e5ff;';
        btnF.innerText = '📁 Pilih Folder';
        var inpF = document.createElement('input');
        inpF.type = 'file'; inpF.setAttribute('webkitdirectory', ''); inpF.multiple = true; inpF.hidden = true;
        libAct.appendChild(btnF); libAct.appendChild(inpF);

        btnF.onclick = function() { inpF.click(); };
        inpF.onchange = function(e) {
            var files = Array.from(e.target.files || []).filter(function(f) {
                return f.type.startsWith('audio/') || f.type.startsWith('video/') || /\.(mp3|wav|m4a|flac|ogg|mp4|mkv|webm)$/i.test(f.name);
            });
            var mainInp = document.getElementById('fileInput');
            if (files.length && mainInp) {
                var dt = new DataTransfer(); files.forEach(function(f) { dt.items.add(f); });
                mainInp.files = dt.files; mainInp.dispatchEvent(new Event('change'));
                toast('✓ ' + files.length + ' lagu dimuat');
            }
            e.target.value = '';
        };

        var qInp = document.createElement('input');
        qInp.type = 'text'; qInp.placeholder = '🔍 Cari judul lagu atau video...';
        qInp.style.cssText = 'width:100%;padding:9px 12px;margin-top:10px;border-radius:9px;border:1px solid #26314d;background:#0e1320;color:#fff;font-size:.78rem;outline:none;';
        libAct.parentNode.insertBefore(qInp, document.getElementById('playlist'));
        qInp.oninput = function() {
            var q = qInp.value.toLowerCase().trim();
            document.querySelectorAll('#playlist li').forEach(function(li) {
                li.style.display = li.innerText.toLowerCase().includes(q) ? '' : 'none';
            });
        };
    }

    var vc = document.getElementById('videoContainer'), lrcLines = [];
    if (vc && !document.getElementById('pkLrcOverlay')) {
        var lrcBox = document.createElement('div');
        lrcBox.id = 'pkLrcOverlay';
        lrcBox.style.cssText = 'position:absolute;bottom:12px;left:10px;right:10px;text-align:center;z-index:5;pointer-events:none;text-shadow:0 2px 8px #000;';
        lrcBox.innerHTML = '<div id="lrcNow" style="font-size:.9rem;font-weight:800;color:#00e5ff;"></div><div id="lrcNext" style="font-size:.72rem;color:#cbd5e1;"></div>';
        vc.appendChild(lrcBox);

        var btnLrc = document.createElement('button');
        btnLrc.type = 'button'; btnLrc.innerText = '+ LRC';
        btnLrc.style.cssText = 'position:absolute;top:10px;right:48px;z-index:6;background:rgba(12,16,28,.85);color:#ff4081;border:1px solid #2c3654;border-radius:8px;padding:5px 8px;font-size:.66rem;font-weight:800;';
        var inpLrc = document.createElement('input'); inpLrc.type = 'file'; inpLrc.accept = '.lrc,.txt'; inpLrc.hidden = true;
        vc.appendChild(btnLrc); vc.appendChild(inpLrc);
        btnLrc.onclick = function() { inpLrc.click(); };
        inpLrc.onchange = function(e) {
            var f = e.target.files && e.target.files[0]; if (!f) return;
            var r = new FileReader();
            r.onload = function() {
                lrcLines = [];
                r.result.split(/\r?\n/).forEach(function(l) {
                    var m = l.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);
                    if (m) lrcLines.push({ t: parseInt(m[1], 10) * 60 + parseFloat(m[2]), text: m[3].trim() });
                });
                lrcLines.sort(function(a, b) { return a.t - b.t; });
                toast('✓ Lirik dimuat (' + lrcLines.length + ' baris)');
            };
            r.readAsText(f); e.target.value = '';
        };
        setInterval(function() {
            var m = document.getElementById('mediaPlayer');
            if (m && lrcLines.length) {
                var ct = m.currentTime, idx = -1;
                for (var i = 0; i < lrcLines.length; i++) { if (ct >= lrcLines[i].t) idx = i; else break; }
                document.getElementById('lrcNow').innerText = idx >= 0 ? lrcLines[idx].text : '';
                document.getElementById('lrcNext').innerText = (idx + 1 < lrcLines.length) ? lrcLines[idx + 1].text : '';
            }
        }, 250);
    }

    var setTab = document.getElementById('tab-settings') || document.getElementById('tab-setting') || document.querySelectorAll('.tab-content')[1];
    if (setTab && !document.getElementById('sleepTimerBox')) {
        var copyEl = Array.from(setTab.children).find(function(el) { return el.innerText && el.innerText.indexOf('All Rights Reserved') !== -1; });
        var stBox = document.createElement('div');
        stBox.className = 'control-group'; stBox.id = 'sleepTimerBox';
        stBox.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3>Sleep Timer (Mati Otomatis)</h3><span id="sleepTimerBadge" class="status-pill">OFF</span></div>' +
            '<div class="routing-grid" style="grid-template-columns:repeat(4,1fr);">' +
            '<button type="button" class="route-card" data-mins="15"><span class="r-title" style="font-size:.75rem;">15 Mnt</span></button>' +
            '<button type="button" class="route-card" data-mins="30"><span class="r-title" style="font-size:.75rem;">30 Mnt</span></button>' +
            '<button type="button" class="route-card" data-mins="60"><span class="r-title" style="font-size:.75rem;">60 Mnt</span></button>' +
            '<button type="button" class="route-card active" data-mins="0"><span class="r-title" style="font-size:.75rem;">Mati</span></button></div>';

        var oriBox = document.createElement('div');
        oriBox.className = 'control-group'; oriBox.id = 'screenOrientBox';
        oriBox.innerHTML = '<h3>Orientasi Layar (TV / Karaoke)</h3><div class="routing-grid" style="grid-template-columns:repeat(3,1fr);">' +
            '<button type="button" class="route-card active" data-ori="any"><span class="r-title" style="font-size:.75rem;">Otomatis</span></button>' +
            '<button type="button" class="route-card" data-ori="portrait"><span class="r-title" style="font-size:.75rem;">Portrait</span></button>' +
            '<button type="button" class="route-card" data-ori="landscape"><span class="r-title" style="font-size:.75rem;">Landscape</span></button></div>';

        if (copyEl) { setTab.insertBefore(stBox, copyEl); setTab.insertBefore(oriBox, copyEl); }
        else { setTab.appendChild(stBox); setTab.appendChild(oriBox); }

        var secLeft = 0, tInt = null;
        stBox.addEventListener('click', function(e) {
            var b = e.target.closest('.route-card'); if (!b) return;
            stBox.querySelectorAll('.route-card').forEach(function(c) { c.classList.remove('active'); }); b.classList.add('active');
            clearInterval(tInt); var mins = parseInt(b.dataset.mins || '0', 10), badge = document.getElementById('sleepTimerBadge');
            if (!mins) { if (badge) { badge.innerText = 'OFF'; badge.classList.remove('active'); } return; }
            secLeft = mins * 60; if (badge) { badge.innerText = mins + ':00'; badge.classList.add('active'); }
            tInt = setInterval(function() {
                secLeft--;
                if (badge) badge.innerText = String(Math.floor(secLeft / 60)).padStart(2, '0') + ':' + String(secLeft % 60).padStart(2, '0');
                if (secLeft <= 0) { clearInterval(tInt); if (badge) badge.innerText = 'SELESAI'; document.getElementById('mediaPlayer')?.pause(); }
            }, 1000);
        });
        oriBox.addEventListener('click', function(e) {
            var b = e.target.closest('.route-card'); if (!b) return;
            oriBox.querySelectorAll('.route-card').forEach(function(c) { c.classList.remove('active'); }); b.classList.add('active');
            try { b.dataset.ori === 'any' ? screen.orientation?.unlock?.() : screen.orientation?.lock?.(b.dataset.ori); } catch (err) {}
        });
    }

    function filterConnectedRoutes(notify) {
        var hasBtIn = false, hasWiredIn = false, hasBtOut = false, hasWiredOut = false;
        if (window.AndroidAudio?.scanHardwareDevices) {
            var p = window.AndroidAudio.scanHardwareDevices().split('|');
            hasBtIn = p[0] === '1'; hasWiredIn = p[1] === '1'; hasBtOut = p[2] === '1'; hasWiredOut = p[3] === '1';
        }
        document.querySelectorAll('#panelEqMic .route-card, #tab-eq-music .route-card').forEach(function(card) {
            var txt = (card.innerText || '').toLowerCase();
            var isIn = card.closest('#micInputRouteGroup') || (card.parentElement?.parentElement?.innerText.indexOf('INPUT MIKROFON') !== -1);
            if (txt.indexOf('bluetooth') !== -1) card.style.display = (isIn ? hasBtIn : hasBtOut) ? 'flex' : 'none';
            else if (txt.indexOf('kabel') !== -1 || txt.indexOf('aux') !== -1 || txt.indexOf('jack') !== -1) card.style.display = (isIn ? hasWiredIn : hasWiredOut) ? 'flex' : 'none';
        });
        if (notify) toast('✓ Perangkat audio terhubung diperbarui');
    }
    document.addEventListener('click', function(e) {
        if (e.target.closest('#btnScanAudioDevices') || (e.target.innerText || '').trim().indexOf('Scan') !== -1) filterConnectedRoutes(true);
    });
    setTimeout(function() { filterConnectedRoutes(false); }, 450);
})();
