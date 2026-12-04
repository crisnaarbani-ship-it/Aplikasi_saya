(function() {
    var lastState = { btIn: false, wiredIn: false, btOut: false, wiredOut: false };

    function applyHardwareState(btIn, wiredIn, btOut, wiredOut) {
        lastState = { btIn: btIn, wiredIn: wiredIn, btOut: btOut, wiredOut: wiredOut };
        var inGroup = document.getElementById('micInputRouteGroup');
        var outGroup = document.getElementById('audioOutputRouteGroup');
        if (!inGroup || !outGroup) return;

        var inCards = Array.from(inGroup.querySelectorAll('.route-card'));
        inCards.forEach(function(c) {
            var k = c.dataset.in || '';
            if (k === 'bt') c.style.setProperty('display', btIn ? 'flex' : 'none', 'important');
            else if (k === 'wired') c.style.setProperty('display', wiredIn ? 'flex' : 'none', 'important');
            else c.style.setProperty('display', 'flex', 'important');
        });
        if (btIn) inCards.find(c => c.dataset.in === 'bt')?.click();
        else if (wiredIn) inCards.find(c => c.dataset.in === 'wired')?.click();
        else inCards.find(c => c.dataset.in === 'hp')?.click();

        var outCards = Array.from(outGroup.querySelectorAll('.route-card'));
        outCards.forEach(function(c) {
            var k = c.dataset.out || '';
            if (k === 'bt') c.style.setProperty('display', btOut ? 'flex' : 'none', 'important');
            else if (k === 'wired') c.style.setProperty('display', wiredOut ? 'flex' : 'none', 'important');
            else c.style.setProperty('display', 'flex', 'important');
        });
        if (btOut) outCards.find(c => c.dataset.out === 'bt')?.click();
        else if (wiredOut) outCards.find(c => c.dataset.out === 'wired')?.click();
        else outCards.find(c => c.dataset.out === 'hp')?.click();

        var aIn = inGroup.querySelector('.route-card.active .r-title')?.innerText || 'Mic HP Internal';
        var aOut = outGroup.querySelector('.route-card.active .r-title')?.innerText || 'Speaker HP Internal';
        document.querySelectorAll('*').forEach(function(el) {
            if (el.children.length === 0 && el.innerText && /^(Terkunci:|Aktif:)/.test(el.innerText.trim())) {
                el.innerText = 'Aktif: ' + aIn + ' -> Output ' + aOut;
            }
        });
    }

    function detectNow(showToast) {
        if (window.AndroidAudioNative && typeof window.AndroidAudioNative.scanHardwareDevices === 'function') {
            var p = String(window.AndroidAudioNative.scanHardwareDevices()).split('|');
            applyHardwareState(p[0] === '1', p[1] === '1', p[2] === '1', p[3] === '1');
            if (showToast) {
                var t = document.getElementById('pkScanNotice');
                if (!t) {
                    t = document.createElement('div'); t.id = 'pkScanNotice';
                    t.style.cssText = 'position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:#00e5ff;color:#051018;padding:8px 16px;border-radius:99px;font-size:.75rem;font-weight:800;z-index:99999;transition:opacity .25s;';
                    document.body.appendChild(t);
                }
                t.innerText = '✓ Pemindaian hardware selesai';
                t.style.opacity = '1';
                clearTimeout(t._tm); t._tm = setTimeout(function() { t.style.opacity = '0'; }, 1600);
            }
            return;
        }

        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
            navigator.mediaDevices.enumerateDevices().then(function(devs) {
                var btIn = false, wIn = false, btOut = false, wOut = false;
                devs.forEach(function(d) {
                    var l = (d.label || '').toLowerCase();
                    if (l.includes('bluetooth') || l.includes('a2dp') || l.includes('sco') || d.deviceId === 'communications') {
                        if (d.kind === 'audioinput') btIn = true; else btOut = true;
                    } else if (l.includes('wired') || l.includes('headphone') || l.includes('headset') || l.includes('usb')) {
                        if (d.kind === 'audioinput') wIn = true; else wOut = true;
                    }
                });
                applyHardwareState(btIn, wIn, btOut, wOut);
            });
        }
    }

    // Tangkap klik tombol Scan pada fase capture agar tidak ditimpa ulang oleh skrip lama
    document.addEventListener('click', function(e) {
        var scanBtn = e.target.closest('#btnScanAudioDevices') || (e.target.closest('button') && e.target.closest('button').innerText.includes('Scan') ? e.target.closest('button') : null);
        if (scanBtn) {
            e.stopImmediatePropagation();
            e.preventDefault();
            detectNow(true);
            setTimeout(function() { detectNow(false); }, 250);
            setTimeout(function() { detectNow(false); }, 550);
            return;
        }
        if (e.target.closest('#btnTabEqMic, #btnToggleMic')) {
            setTimeout(function() { detectNow(false); }, 100);
        }
    }, true);

    if (navigator.mediaDevices?.addEventListener) {
        navigator.mediaDevices.addEventListener('devicechange', function() { detectNow(false); });
    }

    detectNow(false);
    setTimeout(function() { detectNow(false); }, 400);
    setTimeout(function() { detectNow(false); }, 1200);
    setInterval(function() { detectNow(false); }, 2500);
})();
