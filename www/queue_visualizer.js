// =========================================================
// PENCARIAN CEPAT PUSTAKA & PENGATUR ANTREAN LAGU
// =========================================================
let playlistSearchQuery = '';

document.getElementById('searchPlaylistInput').addEventListener('input', (e) => {
    playlistSearchQuery = (e.target.value || '').toLowerCase().trim();
    renderPlaylist();
});

// Fungsi pindah urutan antrean lagu (naik/turun)
window.moveTrackOrder = function(index, direction) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= playlistData.length) return;

    const currentTrackObj = playlistData[currentTrackIndex];
    const [movedItem] = playlistData.splice(index, 1);
    playlistData.splice(newIndex, 0, movedItem);

    if (currentTrackObj) {
        currentTrackIndex = playlistData.indexOf(currentTrackObj);
    }
    renderPlaylist();
};

// Timpa renderPlaylist agar mendukung filter pencarian + tombol antrean ▲ ▼ + tombol hapus ✕
renderPlaylist = function() {
    const ul = document.getElementById('playlist');
    if (!ul) return;
    ul.innerHTML = '';

    playlistData.forEach((it, i) => {
        if (playlistSearchQuery && !it.name.toLowerCase().includes(playlistSearchQuery)) {
            return;
        }

        const li = document.createElement('li');
        li.className = i === currentTrackIndex ? 'playing' : '';

        const span = document.createElement('span');
        span.className = 'track-name-span';
        span.innerText = (it.type.includes('video') ? '[VIDEO] ' : '[AUDIO] ') + it.name;
        span.onclick = () => loadTrack(i);

        const actions = document.createElement('div');
        actions.className = 'track-actions-group';

        const upBtn = document.createElement('button');
        upBtn.className = 'btn-queue-move';
        upBtn.innerText = '▲';
        upBtn.title = 'Naikkan Antrean';
        upBtn.onclick = (e) => { e.stopPropagation(); window.moveTrackOrder(i, -1); };

        const downBtn = document.createElement('button');
        downBtn.className = 'btn-queue-move';
        downBtn.innerText = '▼';
        downBtn.title = 'Turunkan Antrean';
        downBtn.onclick = (e) => { e.stopPropagation(); window.moveTrackOrder(i, 1); };

        const delBtn = document.createElement('button');
        delBtn.className = 'btn-del-track';
        delBtn.innerText = '✕';
        delBtn.title = 'Hapus Lagu';
        delBtn.onclick = async (e) => {
            e.stopPropagation();
            const removed = playlistData.splice(i, 1)[0];
            if (removed && removed.id && typeof removeTrackFromDB === 'function') {
                await removeTrackFromDB(removed.id);
            }
            if (currentTrackIndex >= playlistData.length) {
                currentTrackIndex = Math.max(0, playlistData.length - 1);
            }
            renderPlaylist();
        };

        actions.appendChild(upBtn);
        actions.appendChild(downBtn);
        actions.appendChild(delBtn);

        li.appendChild(span);
        li.appendChild(actions);
        ul.appendChild(li);
    });
};

// =========================================================
// VISUALIZER SPEKTRUM AUDIO REAL-TIME (4 PILIHAN GAYA)
// =========================================================
let analyserNode = null;
let specEnabled = localStorage.getItem('pk_spec_enabled') !== 'false';
let specStyle = localStorage.getItem('pk_spec_style') || 'bars';
let peakHoldArray = new Float32Array(48);

const specCanvas = document.getElementById('audioVisualizer');
const specCtx = specCanvas ? specCanvas.getContext('2d') : null;
const btnSpecToggle = document.getElementById('btnSpecToggle');

function updateSpecToggleUI() {
    if (!btnSpecToggle || !specCanvas) return;
    btnSpecToggle.innerText = 'Spec: ' + (specEnabled ? 'ON' : 'OFF');
    btnSpecToggle.classList.toggle('active-chip', specEnabled);
    specCanvas.style.display = specEnabled ? 'block' : 'none';
}

if (btnSpecToggle) {
    btnSpecToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        specEnabled = !specEnabled;
        localStorage.setItem('pk_spec_enabled', specEnabled);
        updateSpecToggleUI();
    });
}

document.querySelectorAll('#specStyleGroup .route-card').forEach(card => {
    if (card.dataset.spec === specStyle) card.classList.add('active');
    else card.classList.remove('active');

    card.addEventListener('click', () => {
        document.querySelectorAll('#specStyleGroup .route-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        specStyle = card.dataset.spec;
        localStorage.setItem('pk_spec_style', specStyle);
        peakHoldArray.fill(0);
    });
});

function connectAnalyserNode() {
    if (!audioCtx || !trebleFilter || analyserNode) return;
    try {
        analyserNode = audioCtx.createAnalyser();
        analyserNode.fftSize = 128;
        analyserNode.smoothingTimeConstant = 0.8;
        trebleFilter.connect(analyserNode);
    } catch (e) {}
}

function renderSpectrumLoop() {
    requestAnimationFrame(renderSpectrumLoop);
    if (!specEnabled || !specCanvas || !specCtx) return;

    if (specCanvas.width !== specCanvas.clientWidth || specCanvas.height !== specCanvas.clientHeight) {
        specCanvas.width = specCanvas.clientWidth || 300;
        specCanvas.height = specCanvas.clientHeight || 42;
    }

    const w = specCanvas.width;
    const h = specCanvas.height;
    specCtx.clearRect(0, 0, w, h);

    if (!analyserNode) {
        connectAnalyserNode();
        return;
    }

    const freqLen = analyserNode.frequencyBinCount;
    const data = new Uint8Array(freqLen);

    if (specStyle === 'wave') {
        analyserNode.getByteTimeDomainData(data);
        specCtx.lineWidth = 2;
        specCtx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
        specCtx.beginPath();
        const slice = w / freqLen;
        for (let i = 0; i < freqLen; i++) {
            const v = data[i] / 128.0;
            const y = (v * h) / 2;
            if (i === 0) specCtx.moveTo(0, y);
            else specCtx.lineTo(i * slice, y);
        }
        specCtx.stroke();
        return;
    }

    analyserNode.getByteFrequencyData(data);
    const bars = 40;
    const barW = (w / bars) - 2;

    for (let i = 0; i < bars; i++) {
        const val = data[i] || 0;
        const barH = (val / 255) * (h - 6);
        const x = i * (barW + 2);

        if (specStyle === 'mirror') {
            const midY = h / 2;
            const halfH = barH / 2;
            specCtx.fillStyle = 'rgba(0, 229, 255, 0.78)';
            specCtx.fillRect(x, midY - halfH, barW, halfH * 2);
        } else {
            const grad = specCtx.createLinearGradient(0, h, 0, h - barH);
            grad.addColorStop(0, 'rgba(0, 145, 234, 0.65)');
            grad.addColorStop(1, 'rgba(0, 229, 255, 0.92)');
            specCtx.fillStyle = grad;
            specCtx.fillRect(x, h - barH, barW, barH);

            if (specStyle === 'peaks') {
                if (barH > peakHoldArray[i]) peakHoldArray[i] = barH;
                else peakHoldArray[i] = Math.max(0, peakHoldArray[i] - 0.7);
                specCtx.fillStyle = '#ffffff';
                specCtx.fillRect(x, h - peakHoldArray[i] - 2, barW, 2);
            }
        }
    }
}

mediaElement.addEventListener('play', () => setTimeout(connectAnalyserNode, 200));
window.addEventListener('DOMContentLoaded', () => {
    updateSpecToggleUI();
    renderSpectrumLoop();
});
