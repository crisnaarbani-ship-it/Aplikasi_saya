(function() {
    var st = document.createElement('style');
    st.innerHTML = '#appInfoResetBox, #btnFactoryReset { display: none !important; }';
    document.head.appendChild(st);

    function nukeBrandCard() {
        var resetBtn = document.getElementById('btnFactoryReset');
        if (resetBtn) {
            var box = resetBtn.closest('.control-group') || resetBtn.parentElement;
            if (box) box.remove();
        }
        document.querySelectorAll('div').forEach(function(el) {
            if (el.children.length > 0 && el.children.length <= 4 && el.innerText && el.innerText.indexOf('Offline 15-Band Audio Engine') !== -1) {
                el.style.setProperty('display', 'none', 'important');
                el.remove();
            }
        });
    }
    nukeBrandCard();
    setInterval(nukeBrandCard, 200);
})();
