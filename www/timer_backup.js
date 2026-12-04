let sleepCountdownSec = 0, sleepTimerHandle = null;

function formatSleepTime(sec) {
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}

document.querySelectorAll('#sleepTimerGroup .route-card').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('#sleepTimerGroup .route-card').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const mins = parseInt(btn.dataset.mins || '0', 10);
        clearInterval(sleepTimerHandle);
        const badge = document.getElementById('sleepTimerBadge');
        if (mins <= 0) {
            sleepCountdownSec = 0;
            if (badge) { badge.innerText = 'OFF'; badge.classList.remove('active'); }
            return;
        }
        sleepCountdownSec = mins * 60;
        if (badge) { badge.innerText = formatSleepTime(sleepCountdownSec); badge.classList.add('active'); }
        sleepTimerHandle = setInterval(async () => {
            sleepCountdownSec--;
            if (sleepCountdownSec > 0) {
                if (badge) badge.innerText = formatSleepTime(sleepCountdownSec);
            } else {
                clearInterval(sleepTimerHandle);
                if (badge) { badge.innerText = 'SELESAI'; badge.classList.remove('active'); }
                document.querySelectorAll('#sleepTimerGroup .route-card').forEach(b => b.classList.remove('active'));
                document.querySelector('#sleepTimerGroup [data-mins="0"]')?.classList.add('active');
                if (typeof mediaElement !== 'undefined' && mediaElement) { mediaElement.pause(); if (typeof setPlayIcon === 'function') setPlayIcon(false); }
                if (typeof isMicActive !== 'undefined' && isMicActive && typeof stopMicCompletely === 'function') await stopMicCompletely();
                if (window.AndroidAudio?.configureBackground) window.AndroidAudio.configureBackground(false, false);
            }
        }, 1000);
    });
});

document.getElementById('btnExportBackup')?.addEventListener('click', () => {
    document.getElementById('btnSaveTone')?.click();
    document.getElementById('btnSaveEq')?.click();
    const backupObj = { app: 'ProKaraoke DSP Studio', exportedAt: new Date().toISOString(), storage: {} };
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('pk_') && k !== 'pk_saved_recs_list') backupObj.storage[k] = localStorage.getItem(k);
    }
    const fileName = 'ProKaraoke_Backup_' + new Date().toISOString().slice(0, 10) + '.json';
    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);

    const statusText = 'Dibackup: Download/' + fileName;
    localStorage.setItem('pk_last_backup_path', statusText);
    const pTxt = document.getElementById('backupPathText');
    if (pTxt) pTxt.innerText = statusText;
});

document.getElementById('btnImportBackup')?.addEventListener('click', () => {
    document.getElementById('backupFileInput')?.click();
});

document.getElementById('backupFileInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            if (!parsed || !parsed.storage) throw new Error('Format file cadangan tidak valid.');
            Object.entries(parsed.storage).forEach(([k, v]) => localStorage.setItem(k, v));
            const statusText = 'Dipulihkan: ' + file.name;
            localStorage.setItem('pk_last_backup_path', statusText);
            const pTxt = document.getElementById('backupPathText');
            if (pTxt) pTxt.innerText = statusText;
            alert('Pengaturan berhasil dipulihkan dari ' + file.name);
            location.reload();
        } catch (err) {
            alert('Gagal memulihkan: ' + err.message);
        }
    };
    reader.readAsText(file);
    e.target.value = '';
});

window.addEventListener('DOMContentLoaded', () => {
    const lastPath = localStorage.getItem('pk_last_backup_path');
    const pTxt = document.getElementById('backupPathText');
    if (lastPath && pTxt) pTxt.innerText = lastPath;
});

// =========================================================
// KONTROL NOTIFIKASI MEDIA & FACTORY RESET PENGATURAN
// =========================================================
window.onNotifMediaCmd = function(cmd) {
    if (cmd === 'prev') document.getElementById('btnPrev')?.click();
    else if (cmd === 'next') document.getElementById('btnNext')?.click();
    else if (cmd === 'toggle') document.getElementById('btnPlayPause')?.click();
};

function syncNotifNow() {
    if (window.AndroidAudio?.updateNotificationMeta) {
        const title = document.getElementById('trackTitle')?.innerText || 'ProKaraoke DSP Studio';
        const playing = typeof mediaElement !== 'undefined' && mediaElement && !mediaElement.paused;
        window.AndroidAudio.updateNotificationMeta(title, playing);
    }
}

mediaElement?.addEventListener('play', syncNotifNow);
mediaElement?.addEventListener('pause', syncNotifNow);

document.getElementById('btnFactoryReset')?.addEventListener('click', () => {
    if (confirm('Hapus semua racikan EQ, Tone, dan pengaturan agar kembali seperti baru di-install?')) {
        Object.keys(localStorage).forEach(k => {
            if (k.startsWith('pk_') && k !== 'pk_saved_recs_list') localStorage.removeItem(k);
        });
        alert('Pengaturan berhasil dikembalikan ke awal.');
        location.reload();
    }
});
