(function() {
    var st = document.createElement('style');
    st.innerHTML = '#pkSplashScreen{display:none!important;pointer-events:none!important;}' +
        '.tab-nav{display:grid!important;grid-template-columns:repeat(5,1fr)!important;position:sticky!important;top:51px!important;z-index:5000!important;pointer-events:auto!important;}' +
        '.tab-nav .tab-btn{pointer-events:auto!important;cursor:pointer!important;}' +
        '.video-placeholder,canvas,#pkLrcOverlay{pointer-events:none!important;}';
    document.head.appendChild(st);

    function moveResetToBottom() {
        var panels = Array.from(document.querySelectorAll('.tab-content'));
        var settingTab = document.getElementById('tab-settings') || document.getElementById('tab-setting') || panels[1];
        var container = settingTab || document.querySelector('.app-container') || document.body;

        document.querySelectorAll('button').forEach(function(btn) {
            if (btn.innerText && btn.innerText.indexOf('Reset Semua Pengaturan') !== -1) {
                var card = btn.closest('.control-group') || btn.parentElement;
                if (card && card.parentElement) {
                    container.appendChild(card);
                }
            }
        });
    }

    moveResetToBottom();
    setTimeout(moveResetToBottom, 300);
    setTimeout(moveResetToBottom, 900);
})();

(function(){
    var s = document.createElement('style');
    s.innerHTML = '#appInfoResetBox{display:none!important;}';
    document.head.appendChild(s);
    function nukeCard(){
        document.querySelectorAll('.control-group, div').forEach(function(el){
            if(el.innerText && el.innerText.indexOf('Versi 1.0 Pro') !== -1 && el.innerText.indexOf('Offline 15-Band') !== -1 && el.offsetHeight < 260){
                el.remove();
            }
        });
    }
    nukeCard();
    setTimeout(nukeCard, 200);
    setTimeout(nukeCard, 600);
})();
