(function() {
    function enforceSmartAudioRouting() {
        var inGroup = document.getElementById('micInputRouteGroup');
        var outGroup = document.getElementById('audioOutputRouteGroup');
        if (!outGroup) {
            document.querySelectorAll('.control-group').forEach(function(g) {
                var h = g.querySelector('h3');
                if (h && h.innerText.toUpperCase().includes('OUTPUT AUDIO')) outGroup = g.querySelector('.routing-grid');
                if (h && h.innerText.toUpperCase().includes('INPUT MIKROFON')) inGroup = g.querySelector('.routing-grid');
            });
        }
        if (!outGroup) return;

        var checkAndFilter = function(hasBt, hasWired) {
            var outCards = Array.from(outGroup.querySelectorAll('.route-card'));
            var hpCard = outCards.find(c => c.dataset.out === 'hp' || c.innerText.toLowerCase().includes('speaker hp'));

            outCards.forEach(function(c) {
                var txt = c.innerText.toLowerCase();
                if (c.dataset.out === 'bt' || txt.includes('bluetooth')) {
                    c.style.setProperty('display', hasBt ? 'flex' : 'none', 'important');
                } else if (c.dataset.out === 'wired' || txt.includes('kabel') || txt.includes('aux')) {
                    c.style.setProperty('display', hasWired ? 'flex' : 'none', 'important');
                } else {
                    c.style.setProperty('display', 'flex', 'important');
                }
            });

            // Pilih otomatis output yang tersedia
            if (hasBt) {
                var bt = outCards.find(c => c.dataset.out === 'bt' || c.innerText.toLowerCase().includes('bluetooth'));
                if (bt && !bt.classList.contains('active')) bt.click();
            } else if (hasWired) {
                var wr = outCards.find(c => c.dataset.out === 'wired' || c.innerText.toLowerCase().includes('kabel'));
                if (wr && !wr.classList.contains('active')) wr.click();
            } else if (hpCard && !hpCard.classList.contains('active')) {
                hpCard.click();
            }

            // Perbarui label Terkunci agar tidak tertulis "Mati -> Otomatis"
            var aIn = inGroup?.querySelector('.route-card.active .r-title')?.innerText || 'Mikrofon 1';
            var aOut = outGroup?.querySelector('.route-card.active .r-title')?.innerText || 'Speaker HP';
            document.querySelectorAll('*').forEach(function(el) {
                if (el.children.length === 0 && el.innerText && el.innerText.trim().startsWith('Terkunci:')) {
                    var targetTxt = 'Terkunci: ' + aIn + ' -> ' + aOut;
                    if (el.innerText !== targetTxt) el.innerText = targetTxt;
                }
            });
        };

        // 1. Cek jembatan Android Native jika di APK
        if (window.AndroidAudio && typeof window.AndroidAudio.scanHardwareDevices === 'function') {
            var p = String(window.AndroidAudio.scanHardwareDevices()).split('|');
            checkAndFilter(p[2] === '1', p[3] === '1');
            return;
        }

        // 2. Cek perangkat lewat WebAudio enumerateDevices tanpa memaksa tampilkan kartu yang tidak ada
        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
            navigator.mediaDevices.enumerateDevices().then(function(devs) {
                var hasBt = false, hasWired = false;
                devs.forEach(function(d) {
                    var lbl = (d.label || '').toLowerCase();
                    if (lbl.includes('bluetooth') || lbl.includes('a2dp') || lbl.includes('sco')) hasBt = true;
                    if (lbl.includes('wired') || lbl.includes('headphone') || lbl.includes('headset') || lbl.includes('usb')) hasWired = true;
                });
                checkAndFilter(hasBt, hasWired);
            }).catch(function() {
                checkAndFilter(false, false);
            });
        } else {
            checkAndFilter(false, false);
        }
    }

    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
        navigator.mediaDevices.addEventListener('devicechange', enforceSmartAudioRouting);
    }
    document.addEventListener('click', function(e) {
        if (e.target.closest('button')) setTimeout(enforceSmartAudioRouting, 60);
    });

    enforceSmartAudioRouting();
    setTimeout(enforceSmartAudioRouting, 300);
    setTimeout(enforceSmartAudioRouting, 900);
    setInterval(enforceSmartAudioRouting, 1500);
})();
