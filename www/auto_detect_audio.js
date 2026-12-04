(function() {
    function applyHardwareState(btIn, wiredIn, btOut, wiredOut) {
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

    function detectNow() {
        // 1. Prioritaskan jembatan Android Native (AudioDeviceInfo) di dalam APK
        if (window.AndroidAudioNative && typeof window.AndroidAudioNative.scanHardwareDevices === 'function') {
            var p = String(window.AndroidAudioNative.scanHardwareDevices()).split('|');
            applyHardwareState(p[0] === '1', p[1] === '1', p[2] === '1', p[3] === '1');
            return;
        }
        // 2. Fallback WebAudio API jika dibuka di browser Chrome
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

    document.addEventListener('click', function(e) {
        if (e.target.closest('#btnScanAudioDevices, #btnTabEqMic, #btnToggleMic')) {
            setTimeout(detectNow, 80);
        }
    });
    if (navigator.mediaDevices?.addEventListener) {
        navigator.mediaDevices.addEventListener('devicechange', detectNow);
    }

    detectNow();
    setTimeout(detectNow, 400);
    setTimeout(detectNow, 1200);
    setInterval(detectNow, 2500);
})();
