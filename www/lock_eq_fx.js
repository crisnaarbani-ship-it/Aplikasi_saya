(function() {
    function separateMusicAndVocalFx() {
        var panelMusic = document.getElementById('panelEqMusic');
        var panelMic = document.getElementById('panelEqMic');
        var btnMic = document.getElementById('btnTabEqMic');
        var isMicActive = btnMic && btnMic.classList.contains('active');

        document.querySelectorAll('.control-group').forEach(function(box) {
            var h = box.querySelector('h3');
            if (!h) return;
            var title = h.innerText.toUpperCase();

            if (title.indexOf('STUDIO FX MUSIK') !== -1) {
                if (panelMusic && box.parentElement !== panelMusic) panelMusic.appendChild(box);
                box.style.setProperty('display', isMicActive ? 'none' : 'block', 'important');
            } else if (title.indexOf('STUDIO FX VOKAL') !== -1) {
                if (panelMic && box.parentElement !== panelMic) panelMic.appendChild(box);
                box.style.setProperty('display', isMicActive ? 'block' : 'none', 'important');
            }
        });
    }

    document.addEventListener('click', function(e) {
        if (e.target.closest('#btnTabEqMusic, #btnTabEqMic, .tab-btn')) {
            separateMusicAndVocalFx();
            setTimeout(separateMusicAndVocalFx, 30);
        }
    }, true);

    separateMusicAndVocalFx();
    setTimeout(separateMusicAndVocalFx, 250);
    setTimeout(separateMusicAndVocalFx, 800);
})();
