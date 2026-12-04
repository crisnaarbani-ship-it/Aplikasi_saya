(function() {
    function buildHdLogo() {
        var c = document.createElement('canvas'); c.width = 512; c.height = 512;
        var ctx = c.getContext('2d');
        var bg = ctx.createLinearGradient(0, 0, 512, 512);
        bg.addColorStop(0, '#1e1042'); bg.addColorStop(1, '#0b132b');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(12, 12, 488, 488, 110); ctx.fill();
        var gold = ctx.createLinearGradient(0, 0, 512, 512);
        gold.addColorStop(0, '#ffd700'); gold.addColorStop(0.5, '#ff8c00'); gold.addColorStop(1, '#ff007f');
        ctx.strokeStyle = gold; ctx.lineWidth = 14; ctx.beginPath(); ctx.roundRect(16, 16, 480, 480, 108); ctx.stroke();
        ctx.strokeStyle = 'rgba(0,229,255,0.55)'; ctx.lineWidth = 8; ctx.setLineDash([28, 18]);
        ctx.beginPath(); ctx.arc(256, 256, 185, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#00e5ff';
        ctx.beginPath(); ctx.roundRect(84, 222, 18, 68, 9); ctx.fill();
        ctx.beginPath(); ctx.roundRect(410, 222, 18, 68, 9); ctx.fill();
        ctx.fillStyle = '#ff4081';
        ctx.beginPath(); ctx.roundRect(114, 176, 18, 160, 9); ctx.fill();
        ctx.beginPath(); ctx.roundRect(380, 176, 18, 160, 9); ctx.fill();
        ctx.fillStyle = gold; ctx.beginPath(); ctx.roundRect(208, 112, 96, 174, 48); ctx.fill();
        ctx.strokeStyle = '#150c2e'; ctx.lineWidth = 10; ctx.lineCap = 'round';
        [162, 196, 230].forEach(function(y) { ctx.beginPath(); ctx.moveTo(226, y); ctx.lineTo(286, y); ctx.stroke(); });
        ctx.strokeStyle = gold; ctx.lineWidth = 18;
        ctx.beginPath(); ctx.arc(256, 240, 84, 0, Math.PI, false); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(256, 324); ctx.lineTo(256, 392); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(196, 392); ctx.lineTo(316, 392); ctx.stroke();
        return c.toDataURL('image/png');
    }

    var logoUrl = buildHdLogo();

    if (!document.getElementById('pkSplashHdOverlay')) {
        var st = document.createElement('style');
        st.innerHTML = '@keyframes pkSpin{to{transform:rotate(360deg)}}@keyframes pkBar{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}' +
            '#pkSplashHdOverlay{position:fixed;inset:0;z-index:999999;background:#090c17;display:flex;flex-direction:column;align-items:center;justify-content:center;transition:opacity .4s ease;}' +
            '#pkSplashHdOverlay.hide{opacity:0;pointer-events:none!important;}';
        document.head.appendChild(st);
        var sp = document.createElement('div'); sp.id = 'pkSplashHdOverlay';
        sp.innerHTML = '<div style="position:relative;width:116px;height:116px;display:flex;align-items:center;justify-content:center;margin-bottom:16px;">' +
            '<div style="position:absolute;inset:-6px;border-radius:32px;border:2px dashed #ffd700;opacity:.75;animation:pkSpin 8s linear infinite;"></div>' +
            '<img src="' + logoUrl + '" style="width:104px;height:104px;border-radius:26px;box-shadow:0 0 32px rgba(255,140,0,.55);"></div>' +
            '<div style="font-size:1.25rem;font-weight:900;letter-spacing:1.2px;background:linear-gradient(90deg,#ffd700,#ff4081,#00e5ff);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">PROKARAOKE</div>' +
            '<div style="font-size:.74rem;font-weight:800;letter-spacing:3px;color:#00e5ff;margin-top:2px;">DSP STUDIO PRO</div>' +
            '<div style="display:flex;gap:5px;height:20px;align-items:flex-end;margin-top:20px;">' +
            '<span style="width:4px;height:100%;background:#ffd700;border-radius:4px;animation:pkBar .6s infinite 0s;"></span>' +
            '<span style="width:4px;height:100%;background:#ff4081;border-radius:4px;animation:pkBar .6s infinite .15s;"></span>' +
            '<span style="width:4px;height:100%;background:#00e5ff;border-radius:4px;animation:pkBar .6s infinite .3s;"></span>' +
            '<span style="width:4px;height:100%;background:#a855f7;border-radius:4px;animation:pkBar .6s infinite .45s;"></span></div>';
        document.body.appendChild(sp);
        setTimeout(function() { sp.classList.add('hide'); setTimeout(function() { sp.remove(); }, 420); }, 1300);
    }

    function mountSettingBottom() {
        var setTab = document.getElementById('tab-settings');
        if (!setTab) return;
        setTab.querySelectorAll('.setting-footer-credit, #manualAppIdentityCard, #pkBkBox').forEach(function(e) { e.remove(); });

        var bk = document.createElement('div'); bk.className = 'control-group'; bk.id = 'pkBkBox';
        bk.innerHTML = '<h3>Backup & Restore Pengaturan</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><button type="button" id="btnExpCfg" class="btn-reset" style="padding:9px;color:#00e5ff;border-color:#00e5ff;">⬇ Ekspor JSON</button><button type="button" id="btnImpCfg" class="btn-reset" style="padding:9px;">⬆ Impor JSON</button></div><input type="file" id="inpImpCfg" accept=".json" hidden>';

        var card = document.createElement('div');
        card.id = 'manualAppIdentityCard'; card.className = 'control-group';
        card.style.cssText = 'box-sizing:border-box;width:100%;margin:14px 0 12px 0;padding:14px;border-radius:14px;background:linear-gradient(145deg,#13182b 0%,#1a1433 100%);border:1px solid rgba(255,215,0,0.38);';
        card.innerHTML = '<div style="display:flex;align-items:center;gap:12px;">' +
            '<img src="' + logoUrl + '" style="width:52px;height:52px;border-radius:14px;flex-shrink:0;">' +
            '<div style="flex:1;min-width:0;"><div style="display:flex;align-items:center;justify-content:space-between;">' +
            '<span style="font-size:0.86rem;font-weight:900;color:#ffd700;">PROKARAOKE DSP</span>' +
            '<span style="background:rgba(0,229,255,0.14);color:#00e5ff;border:1px solid rgba(0,229,255,0.35);padding:2px 7px;border-radius:99px;font-size:0.6rem;font-weight:800;">v1.0 PRO</span></div>' +
            '<div style="font-size:0.71rem;color:#cbd5e1;margin-top:3px;">15-Band Dual EQ • Low-Latency Studio Audio</div>' +
            '<div style="display:flex;gap:5px;margin-top:7px;flex-wrap:wrap;">' +
            '<span style="background:rgba(255,215,0,0.1);color:#ffd700;padding:2px 6px;border-radius:5px;font-size:0.6rem;font-weight:700;">48 kHz</span>' +
            '<span style="background:rgba(255,64,129,0.12);color:#ff4081;padding:2px 6px;border-radius:5px;font-size:0.6rem;font-weight:700;">Vocal Remover</span>' +
            '<span style="background:rgba(0,229,255,0.1);color:#38bdf8;padding:2px 6px;border-radius:5px;font-size:0.6rem;font-weight:700;">Auto-Tune</span></div></div></div>';

        var foot = document.createElement('div');
        foot.className = 'setting-footer-credit';
        foot.style.cssText = 'text-align:center;padding:12px 8px 24px 8px;border-top:1px solid rgba(255,255,255,0.07);margin-top:4px;';
        foot.innerHTML = '<div style="font-size:0.74rem;color:#cbd5e1;font-weight:700;">&copy; ' + new Date().getFullYear() + ' ProKaraoke DSP Studio. All Rights Reserved.</div>' +
            '<div style="font-size:0.68rem;font-weight:800;letter-spacing:0.8px;margin-top:5px;background:linear-gradient(90deg,#ffd700,#00e5ff,#ff4081);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">Powered by TERMUX &bull; GITHUB &bull; GOOGLE AI</div>';

        setTab.append(bk, card, foot);

        document.getElementById('btnExpCfg').onclick = function() {
            var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(localStorage)], { type: 'application/json' })); a.download = 'ProKaraoke_Backup.json'; a.click();
        };
        document.getElementById('btnImpCfg').onclick = function() { document.getElementById('inpImpCfg').click(); };
        document.getElementById('inpImpCfg').onchange = function(e) {
            var f = e.target.files?.[0]; if (!f) return;
            var r = new FileReader(); r.onload = function() { Object.assign(localStorage, JSON.parse(r.result)); location.reload(); }; r.readAsText(f);
        };
    }
    setTimeout(mountSettingBottom, 400);
    setTimeout(mountSettingBottom, 1000);
})();
