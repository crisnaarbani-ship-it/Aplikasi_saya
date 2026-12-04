(function() {
    // 1. PUSTAKA: TOMBOL ANTREAN PUTAR (UP-NEXT QUEUE)
    var plEl = document.getElementById('playlist'), upNext = [];
    if (plEl) {
        setInterval(function() {
            plEl.querySelectorAll('li').forEach(function(li, idx) {
                if (li.querySelector('.btn-q')) return;
                var b = document.createElement('button');
                b.type = 'button'; b.className = 'btn-q'; b.innerText = '⏭ Antre';
                b.style.cssText = 'margin-left:auto;margin-right:6px;background:#161e31;color:#00e5ff;border:1px solid #26314d;border-radius:6px;padding:3px 7px;font-size:.66rem;font-weight:700;cursor:pointer;';
                b.onclick = function(e) { e.stopPropagation(); upNext.push(idx); b.innerText = '✓ #' + upNext.length; };
                li.appendChild(b);
            });
        }, 800);
        document.getElementById('mediaPlayer')?.addEventListener('ended', function() {
            if (upNext.length) plEl.querySelectorAll('li')[upNext.shift()]?.click();
        });
    }

    // 2. LAYAR PEMUTAR: PEMUTAR LIRIK KARAOKE (.LRC)
    var vc = document.getElementById('videoContainer'), lrc = [];
    if (vc && !document.getElementById('pkLrcOverlay')) {
        var box = document.createElement('div'); box.id = 'pkLrcOverlay';
        box.style.cssText = 'position:absolute;bottom:10px;left:10px;right:10px;text-align:center;z-index:5;pointer-events:none;text-shadow:0 2px 8px #000;';
        box.innerHTML = '<div id="lrcNow" style="font-size:.9rem;font-weight:800;color:#00e5ff;"></div><div id="lrcNext" style="font-size:.72rem;color:#cbd5e1;"></div>';
        var btn = document.createElement('button'); btn.type = 'button'; btn.innerText = '+ LRC';
        btn.style.cssText = 'position:absolute;top:10px;right:48px;z-index:6;background:rgba(12,16,28,.85);color:#ff4081;border:1px solid #2c3654;border-radius:8px;padding:5px 8px;font-size:.66rem;font-weight:800;cursor:pointer;';
        var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.lrc,.txt'; inp.hidden = true;
        vc.append(box, btn, inp);
        btn.onclick = function() { inp.click(); };
        inp.onchange = function(e) {
            var f = e.target.files?.[0]; if (!f) return;
            var r = new FileReader();
            r.onload = function() {
                lrc = r.result.split(/\r?\n/).map(function(l) {
                    var m = l.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);
                    return m ? { t: +m[1] * 60 + +m[2], text: m[3].trim() } : null;
                }).filter(Boolean).sort(function(a, b) { return a.t - b.t; });
            };
            r.readAsText(f);
        };
        setInterval(function() {
            var m = document.getElementById('mediaPlayer'); if (!m || !lrc.length) return;
            var idx = -1; for (var i = 0; i < lrc.length; i++) { if (m.currentTime >= lrc[i].t) idx = i; else break; }
            document.getElementById('lrcNow').innerText = idx >= 0 ? lrc[idx].text : '';
            document.getElementById('lrcNext').innerText = lrc[idx + 1]?.text || '';
        }, 250);
    }

    // 3. TAB TONE: AUTO-DUCKING MUSIK SAAT BERNYANYI
    var toneTab = document.getElementById('tab-tone');
    if (toneTab && !document.getElementById('pkDuckBox')) {
        var dk = document.createElement('div'); dk.className = 'control-group'; dk.id = 'pkDuckBox';
        dk.innerHTML = '<h3>Auto-Ducking Musik Saat Bernyanyi</h3><div class="switch-row" style="border:none;padding:4px 0;"><div class="switch-info"><span class="s-title">Aktifkan Auto-Ducking</span><span class="s-sub">Kecilkan musik otomatis saat vokal masuk</span></div><label class="toggle-switch"><input type="checkbox" id="toggleVocalDuck"><span class="slider-round"></span></label></div>';
        var sv = document.getElementById('btnSaveTone'); sv ? toneTab.insertBefore(dk, sv) : toneTab.appendChild(dk);
    }

    // 4. TAB EQ MIC: AUTO-TUNE TANGGA NADA VOKAL
    var pMic = document.getElementById('panelEqMic');
    if (pMic && !document.getElementById('pkAtBox')) {
        var at = document.createElement('div'); at.className = 'control-group'; at.id = 'pkAtBox'; at.style.marginTop = '12px';
        at.innerHTML = '<h3>Auto-Tune Tangga Nada Vokal</h3><div class="routing-grid" style="grid-template-columns:repeat(4,1fr);"><button type="button" class="route-card active" data-sc="off"><span class="r-title" style="font-size:.72rem;">Off</span></button><button type="button" class="route-card" data-sc="chromatic"><span class="r-title" style="font-size:.72rem;">Chromatic</span></button><button type="button" class="route-card" data-sc="major"><span class="r-title" style="font-size:.72rem;">Major</span></button><button type="button" class="route-card" data-sc="minor"><span class="r-title" style="font-size:.72rem;">Minor</span></button></div>';
        pMic.appendChild(at);
        at.onclick = function(e) { var b = e.target.closest('.route-card'); if (!b) return; at.querySelectorAll('.route-card').forEach(function(c) { c.classList.remove('active'); }); b.classList.add('active'); };
    }
})();
