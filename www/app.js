const EQ_FREQS = new Array(25,40,63,100,160,250,400,630,1000,1600,2500,4000,6300,10000,16000);
let audioCtx=null,mediaElement=document.getElementById('mediaPlayer'),musicSourceNode=null,micStream=null,micSourceNode=null;
let musicGain=null,micGain=null,delayNode=null,feedbackGain=null,micMasterMute=null,bassFilter=null,midFilter=null,trebleFilter=null;
let musicEqFilters=[],micEqFilters=[],isMicActive=false,isMicBusy=false,isBgEnabled=true,isNotifEnabled=true;
let selectedMicRoute='hp',selectedOutRoute='bt',playlistData=[],currentTrackIndex=0;

function setPlayIcon(p){document.getElementById('iconPlay').style.display=p?'none':'block';document.getElementById('iconPause').style.display=p?'block':'none';}

function initAudioEngine(){
    if(audioCtx)return;
    const AC=window.AudioContext||window.webkitAudioContext;
    audioCtx=new AC({latencyHint:'interactive'});
    musicSourceNode=audioCtx.createMediaElementSource(mediaElement);
    musicGain=audioCtx.createGain();
    let prev=musicSourceNode;
    EQ_FREQS.forEach(freq=>{const f=audioCtx.createBiquadFilter();f.type='peaking';f.frequency.value=freq;f.Q.value=4.3;f.gain.value=0;prev.connect(f);prev=f;musicEqFilters.push(f);});
    prev.connect(musicGain);
    bassFilter=audioCtx.createBiquadFilter();bassFilter.type='lowshelf';bassFilter.frequency.value=200;
    midFilter=audioCtx.createBiquadFilter();midFilter.type='peaking';midFilter.frequency.value=1000;midFilter.Q.value=1.0;
    trebleFilter=audioCtx.createBiquadFilter();trebleFilter.type='highshelf';trebleFilter.frequency.value=3000;
    musicGain.connect(bassFilter);bassFilter.connect(midFilter);midFilter.connect(trebleFilter);trebleFilter.connect(audioCtx.destination);
}

function buildEqUI(id,type){
    const c=document.getElementById(id);if(!c)return;c.innerHTML='';
    EQ_FREQS.forEach((freq,i)=>{
        const d=document.createElement('div');d.className='eq-band';
        const v=document.createElement('span');v.innerText='0dB';
        const s=document.createElement('input');s.type='range';s.min=-12;s.max=12;s.step=0.5;s.value=0;s.dataset.index=i;s.dataset.type=type;
        s.addEventListener('input',e=>{const val=parseFloat(e.target.value);v.innerText=(val>0?'+':'')+val;if(type==='music'&&musicEqFilters[i])musicEqFilters[i].gain.value=val;if(type==='mic'&&micEqFilters[i])micEqFilters[i].gain.value=val;});
        const l=document.createElement('span');l.innerText=freq>=1000?(freq/1000)+'k':freq;
        d.appendChild(v);d.appendChild(s);d.appendChild(l);c.appendChild(d);
    });
}
buildEqUI('eqMusicContainer','music');buildEqUI('eqMicContainer','mic');

window.resetEQ=function(type){document.querySelectorAll('input[data-type="'+type+'"]').forEach((s,i)=>{s.value=0;s.previousElementSibling.innerText='0dB';if(type==='music'&&musicEqFilters[i])musicEqFilters[i].gain.value=0;if(type==='mic'&&micEqFilters[i])micEqFilters[i].gain.value=0;});};

let activeEqTab='music';
window.switchEqMode=function(mode){activeEqTab=mode;document.getElementById('eqMusicContainer').style.display=mode==='music'?'flex':'none';document.getElementById('eqMicContainer').style.display=mode==='mic'?'flex':'none';document.getElementById('btnModeEqMusic').classList.toggle('active',mode==='music');document.getElementById('btnModeEqMic').classList.toggle('active',mode==='mic');};
window.resetCurrentEQ=function(){window.resetEQ(activeEqTab);};

function updateRouteLabel(){const m={hp:'Mic HP',jack:'Jack Kabel',bt:'Bluetooth'},o={bt:'Bluetooth',jack:'Jack Kabel',speaker:'Speaker HP'};const el=document.getElementById('routeStatusInfo');if(el)el.innerText='Terkunci: '+m[selectedMicRoute]+' -> Output '+o[selectedOutRoute];}
function syncSystemServices(){const b=document.getElementById('bgStatusBadge');if(b){b.innerText=isBgEnabled?'BG: ON':'BG: OFF';b.classList.toggle('active',isBgEnabled);}if(window.AndroidAudio&&window.AndroidAudio.configureBackground)window.AndroidAudio.configureBackground(isBgEnabled,isNotifEnabled);if(!isNotifEnabled&&'mediaSession'in navigator)navigator.mediaSession.metadata=null;else if(isNotifEnabled&&playlistData[currentTrackIndex])setupMediaSession(playlistData[currentTrackIndex].name);}
document.getElementById('toggleBgService').addEventListener('change',e=>{isBgEnabled=e.target.checked;syncSystemServices();});
document.getElementById('toggleNotif').addEventListener('change',e=>{isNotifEnabled=e.target.checked;syncSystemServices();});
function applyAudioRouting(){updateRouteLabel();if(window.AndroidAudio&&window.AndroidAudio.setAudioRouting)window.AndroidAudio.setAudioRouting(selectedMicRoute,selectedOutRoute,isMicActive);}

document.querySelectorAll('#micRouteGroup .route-card').forEach(btn=>{btn.addEventListener('click',async()=>{document.querySelectorAll('#micRouteGroup .route-card').forEach(b=>b.classList.remove('active'));btn.classList.add('active');selectedMicRoute=btn.dataset.mic;applyAudioRouting();if(isMicActive){await stopMicCompletely();await new Promise(r=>setTimeout(r,200));await startMic();}});});
document.querySelectorAll('#outRouteGroup .route-card').forEach(btn=>{btn.addEventListener('click',()=>{document.querySelectorAll('#outRouteGroup .route-card').forEach(b=>b.classList.remove('active'));btn.classList.add('active');selectedOutRoute=btn.dataset.out;applyAudioRouting();});});

setInterval(()=>{if(isBgEnabled&&audioCtx&&audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&isBgEnabled){if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});if(mediaElement.src&&!mediaElement.paused)mediaElement.play().catch(()=>{});}});

function updateMicUI(a){const btn=document.getElementById('btnMicToggle'),hdr=document.getElementById('micHeaderBadge'),txt=document.getElementById('micStatusText');btn.innerText=a?'MIC: ON':'MIC: OFF';btn.className=a?'btn-active':'btn-danger';hdr.innerText=a?'MIC: ON':'MIC: OFF';hdr.classList.toggle('active',a);txt.innerText=a?'Mikrofon Aktif (ON)':'Mikrofon Nonaktif (OFF)';}

async function stopMicCompletely(){
    isMicActive=false;updateMicUI(false);
    if(micMasterMute){try{micMasterMute.gain.value=0;micMasterMute.disconnect();}catch(e){}micMasterMute=null;}
    if(micGain){try{micGain.gain.value=0;micGain.disconnect();}catch(e){}micGain=null;}
    if(feedbackGain){try{feedbackGain.gain.value=0;feedbackGain.disconnect();}catch(e){}feedbackGain=null;}
    if(delayNode){try{delayNode.disconnect();}catch(e){}delayNode=null;}
    micEqFilters.forEach(f=>{try{f.disconnect();}catch(e){}});micEqFilters=[];
    if(micSourceNode){try{micSourceNode.disconnect();}catch(e){}micSourceNode=null;}
    if(micStream){micStream.getTracks().forEach(t=>{t.enabled=false;t.stop();});micStream=null;}
    applyAudioRouting();
}

async function startMic(){
    if(isMicBusy)return;isMicBusy=true;
    try{
        await stopMicCompletely();initAudioEngine();if(audioCtx.state==='suspended')await audioCtx.resume();
        isMicActive=true;applyAudioRouting();syncSystemServices();await new Promise(r=>setTimeout(r,250));
        micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:false}});
        micSourceNode=audioCtx.createMediaStreamSource(micStream);
        micGain=audioCtx.createGain();micGain.gain.value=parseFloat(document.getElementById('micVol').value);
        micMasterMute=audioCtx.createGain();micMasterMute.gain.value=1.0;
        delayNode=audioCtx.createDelay();delayNode.delayTime.value=0.22;
        feedbackGain=audioCtx.createGain();feedbackGain.gain.value=parseFloat(document.getElementById('micEcho').value);
        micEqFilters=[];let prev=micSourceNode;
        EQ_FREQS.forEach((freq,i)=>{const f=audioCtx.createBiquadFilter();f.type='peaking';f.frequency.value=freq;f.Q.value=4.3;const s=document.querySelector('input[data-type="mic"][data-index="'+i+'"]');f.gain.value=s?parseFloat(s.value):0;prev.connect(f);prev=f;micEqFilters.push(f);});
        prev.connect(micGain);micGain.connect(micMasterMute);micMasterMute.connect(bassFilter);
        if(parseFloat(document.getElementById('micEcho').value)>0){micGain.connect(delayNode);delayNode.connect(feedbackGain);feedbackGain.connect(delayNode);delayNode.connect(micMasterMute);}
        updateMicUI(true);
    }catch(e){await stopMicCompletely();alert('Gagal akses mic: '+e.message);}finally{isMicBusy=false;}
}

document.getElementById('btnMicToggle').addEventListener('click',async()=>{if(!isMicActive)await startMic();else await stopMicCompletely();});
document.getElementById('musicVol').addEventListener('input',e=>{if(musicGain)musicGain.gain.value=parseFloat(e.target.value);document.getElementById('valMusicVol').innerText=Math.round(e.target.value*100)+'%';});
document.getElementById('micVol').addEventListener('input',e=>{if(micGain)micGain.gain.value=parseFloat(e.target.value);document.getElementById('valMicVol').innerText=Math.round(e.target.value*100)+'%';});
document.getElementById('micEcho').addEventListener('input',e=>{const v=parseFloat(e.target.value);document.getElementById('valEcho').innerText=Math.round(v*100)+'%';if(feedbackGain&&micGain&&delayNode&&micMasterMute){feedbackGain.gain.value=v;try{micGain.disconnect(delayNode);}catch(err){}if(v>0){micGain.connect(delayNode);delayNode.connect(feedbackGain);feedbackGain.connect(delayNode);delayNode.connect(micMasterMute);}}});
document.getElementById('toneBass').addEventListener('input',e=>{if(bassFilter)bassFilter.gain.value=parseFloat(e.target.value);document.getElementById('valBass').innerText=e.target.value+' dB';});
document.getElementById('toneMid').addEventListener('input',e=>{if(midFilter)midFilter.gain.value=parseFloat(e.target.value);document.getElementById('valMid').innerText=e.target.value+' dB';});
document.getElementById('toneTreble').addEventListener('input',e=>{if(trebleFilter)trebleFilter.gain.value=parseFloat(e.target.value);document.getElementById('valTreble').innerText=e.target.value+' dB';});

const mediaPopup=document.getElementById('mediaPopupMenu');
document.getElementById('btnMediaMenu').addEventListener('click',e=>{e.stopPropagation();mediaPopup.style.display=mediaPopup.style.display==='none'?'flex':'none';});
document.addEventListener('click',e=>{if(!mediaPopup.contains(e.target)&&e.target.id!=='btnMediaMenu')mediaPopup.style.display='none';});

const speeds=[1.0,1.25,1.5,2.0,0.5,0.75];let sIdx=0,playMode=0,isAutoPlay=true;
document.getElementById('btnSpeed').addEventListener('click',function(){sIdx=(sIdx+1)%speeds.length;const r=speeds[sIdx];mediaElement.playbackRate=r;this.innerText='Speed: '+r+'x';this.classList.toggle('active-chip',r!==1.0);});
document.getElementById('subInput').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=ev=>{let c=ev.target.result;if(f.name.toLowerCase().endsWith('.srt'))c='WEBVTT\n\n'+c.replace(/\r+/g,'').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,'$1.$2');Array.from(mediaElement.querySelectorAll('track')).forEach(t=>t.remove());const tr=document.createElement('track');tr.kind='subtitles';tr.label='Sub';tr.srclang='id';tr.src=URL.createObjectURL(new Blob([c],{type:'text/vtt'}));tr.default=true;mediaElement.appendChild(tr);if(mediaElement.textTracks&&mediaElement.textTracks[0])mediaElement.textTracks[0].mode='showing';const l=document.getElementById('lblSub');l.innerText='Sub: ON';l.classList.add('active-chip');};r.readAsText(f);});
const zooms=[{l:'Fit',s:1,f:'contain'},{l:'1.3x',s:1.3,f:'contain'},{l:'1.7x',s:1.7,f:'contain'},{l:'Fill',s:1,f:'cover'}];let zIdx=0,rot=0;
function updTrans(){const z=zooms[zIdx];mediaElement.style.objectFit=z.f;mediaElement.style.transform=`rotate(${rot}deg) scale(${z.s*(rot%180!==0?0.65:1)})`;}
document.getElementById('btnZoom').addEventListener('click',function(){zIdx=(zIdx+1)%zooms.length;updTrans();this.innerText='Zoom: '+zooms[zIdx].l;this.classList.toggle('active-chip',zIdx!==0);});
document.getElementById('btnRotate').addEventListener('click',function(){rot=(rot+90)%360;updTrans();document.getElementById('videoPlaceholder').style.transform=`rotate(${rot}deg)`;this.innerText='Rotasi: '+rot+'°';this.classList.toggle('active-chip',rot!==0);});
document.getElementById("btnFullscreen").addEventListener("click", () => {
    const w = document.getElementById("videoWrapper");
    const isFull = w.classList.toggle("video-fullscreen-mode");
    if (isFull) {
        if (w.requestFullscreen) w.requestFullscreen().catch(() => {});
    } else {
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    }
});

function fmtTime(s){if(!s||isNaN(s)||!isFinite(s))return'00:00';const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sc=Math.floor(s%60);return h>0?h+':'+String(m).padStart(2,'0')+':'+String(sc).padStart(2,'0'):String(m).padStart(2,'0')+':'+String(sc).padStart(2,'0');}
function loadTrack(idx){initAudioEngine();if(audioCtx.state==='suspended')audioCtx.resume();currentTrackIndex=idx;const t=playlistData[idx];mediaElement.src=t.url;mediaElement.playbackRate=speeds[sIdx];document.getElementById('trackTitle').innerText=t.name;document.getElementById('videoPlaceholder').style.display=t.type.includes('video')?'none':'flex';mediaElement.play();setPlayIcon(true);syncSystemServices();renderPlaylist();if(isNotifEnabled)setupMediaSession(t.name);}
function setupMediaSession(title){if('mediaSession'in navigator&&isNotifEnabled){navigator.mediaSession.metadata=new MediaMetadata({title:title,artist:'ProKaraoke Studio'});navigator.mediaSession.setActionHandler('play',()=>{mediaElement.play();setPlayIcon(true);});navigator.mediaSession.setActionHandler('pause',()=>{mediaElement.pause();setPlayIcon(false);});navigator.mediaSession.setActionHandler('previoustrack',()=>document.getElementById('btnPrev').click());navigator.mediaSession.setActionHandler('nexttrack',()=>document.getElementById('btnNext').click());}}

mediaElement.addEventListener('loadedmetadata',()=>{document.getElementById('totalTime').innerText=fmtTime(mediaElement.duration);});
mediaElement.addEventListener('timeupdate',()=>{if(mediaElement.duration){document.getElementById('seekBar').value=(mediaElement.currentTime/mediaElement.duration)*100;document.getElementById('currentTime').innerText=fmtTime(mediaElement.currentTime);document.getElementById('totalTime').innerText=fmtTime(mediaElement.duration);}});
document.getElementById('seekBar').addEventListener('input',e=>{if(mediaElement.duration)mediaElement.currentTime=(e.target.value/100)*mediaElement.duration;});
document.getElementById('btnPlayPause').addEventListener('click',()=>{if(!mediaElement.src)return alert('Pilih lagu dulu.');if(mediaElement.paused){mediaElement.play();setPlayIcon(true);syncSystemServices();}else{mediaElement.pause();setPlayIcon(false);}});
document.getElementById('btnNext').addEventListener('click',()=>{if(playlistData.length>0)loadTrack((currentTrackIndex+1)%playlistData.length);});
document.getElementById('btnPrev').addEventListener('click',()=>{if(playlistData.length>0)loadTrack((currentTrackIndex-1+playlistData.length)%playlistData.length);});

document.getElementById('btnPlayMode').addEventListener('click',function(){playMode=(playMode+1)%3;document.getElementById('iconModeOrder').style.display=playMode===0?'block':'none';document.getElementById('iconModeShuffle').style.display=playMode===1?'block':'none';document.getElementById('iconModeOnce').style.display=playMode===2?'block':'none';});
document.getElementById('btnAutoPlay').addEventListener('click',function(){isAutoPlay=!isAutoPlay;this.classList.toggle('active-mode',isAutoPlay);});
mediaElement.addEventListener('ended',()=>{setPlayIcon(false);if(!isAutoPlay||!playlistData.length||playMode===2)return;if(playMode===1)loadTrack(Math.floor(Math.random()*playlistData.length));else if(currentTrackIndex+1<playlistData.length)loadTrack(currentTrackIndex+1);});

document.querySelectorAll('.tab-btn').forEach(btn=>{btn.addEventListener('click',()=>{document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));document.querySelectorAll('.tab-content').forEach(c=>c.classList.remove('active'));btn.classList.add('active');document.getElementById(btn.dataset.target).classList.add('active');document.querySelector('.scrollable-menu-area').scrollTop=0;});});


function savePlaylistMeta() {
    const meta = playlistData.map(x => ({ id: x.id, name: x.name, type: x.type }));
    try { localStorage.setItem("pk_playlist_meta", JSON.stringify(meta)); } catch (e) {}
}

function renderPlaylist() {
    const ul = document.getElementById("playlist");
    if (!ul) return;
    ul.innerHTML = "";
    const frag = document.createDocumentFragment();
    playlistData.forEach((it, i) => {
        const li = document.createElement("li");
        li.className = i === currentTrackIndex ? "playing" : "";
        const sp = document.createElement("span");
        sp.className = "track-name-span";
        sp.innerText = (it.type.includes("video") ? "[VIDEO] " : "[AUDIO] ") + it.name;
        sp.onclick = () => {
            if (!it.url) return alert("Silakan muat ulang file ini dari tombol +");
            loadTrack(i);
        };
        const del = document.createElement("button");
        del.className = "btn-del-track";
        del.innerText = "✕";
        del.onclick = (e) => {
            e.stopPropagation();
            const rm = playlistData.splice(i, 1)[0];
            if (rm && rm.url) URL.revokeObjectURL(rm.url);
            if (currentTrackIndex >= playlistData.length) currentTrackIndex = Math.max(0, playlistData.length - 1);
            savePlaylistMeta();
            renderPlaylist();
        };
        li.append(sp, del);
        frag.appendChild(li);
    });
    ul.appendChild(frag);
}

// Muat file instan tanpa membekukan UI (0 lag)
document.getElementById("fileInput").addEventListener("change", (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    const wasEmpty = playlistData.length === 0;
    for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const id = "trk_" + Date.now() + "_" + i;
        playlistData.push({ id, name: f.name, url: URL.createObjectURL(f), type: f.type || "audio/mpeg" });
    }
    savePlaylistMeta();
    renderPlaylist();
    if (wasEmpty && playlistData.length > 0 && playlistData[0].url) loadTrack(0);
    e.target.value = "";
});

// Muat folder instan tanpa menyalin blob raksasa
const MEDIA_EXT_OK = /\.(mp3|wav|ogg|m4a|aac|flac|opus|wma|mp4|mkv|webm|avi|mov|3gp|ts)$/i;
document.getElementById("folderSelectInput").addEventListener("change", (e) => {
    const all = Array.from(e.target.files);
    const mo = all.filter(f => (f.type && (f.type.startsWith("audio/") || f.type.startsWith("video/"))) || MEDIA_EXT_OK.test(f.name))
                  .sort((a, b) => a.name.localeCompare(b.name));
    if (!mo.length) return alert("Tidak ada file audio/video.");
    const rp = mo[0].webkitRelativePath || "";
    const fn = rp.includes("/") ? rp.split("/")[0] : "Folder (" + mo.length + " file)";
    localStorage.setItem("pk_saved_folder", "📁 " + fn);
    const nameEl = document.getElementById("savedFolderName");
    if (nameEl) nameEl.innerText = "📁 " + fn;

    for (let i = 0; i < mo.length; i++) {
        const f = mo[i];
        const id = "fld_" + f.name + "_" + f.size;
        const iv = (f.type && f.type.startsWith("video/")) || /\.(mp4|mkv|webm|avi|mov|3gp|ts)$/i.test(f.name);
        const mm = iv ? "video/mp4" : "audio/mpeg";
        if (!playlistData.some(p => p.id === id)) {
            playlistData.push({ id, name: f.name, url: URL.createObjectURL(f), type: mm });
        }
    }
    savePlaylistMeta();
    renderPlaylist();
    alert("Folder dimuat (" + mo.length + " file).");
});

document.getElementById('btnSaveTone').addEventListener('click',()=>{localStorage.setItem('pk_tone_settings',JSON.stringify({musicVol:document.getElementById('musicVol').value,micVol:document.getElementById('micVol').value,micEcho:document.getElementById('micEcho').value,bass:document.getElementById('toneBass').value,mid:document.getElementById('toneMid').value,treble:document.getElementById('toneTreble').value}));alert('Pengaturan Tone disimpan.');});
window.saveEqSettings=function(){localStorage.setItem('pk_eq_settings',JSON.stringify({music:Array.from(document.querySelectorAll('input[data-type="music"]')).map(s=>s.value),mic:Array.from(document.querySelectorAll('input[data-type="mic"]')).map(s=>s.value)}));alert('Pengaturan Equalizer disimpan.');};

const I18N_DICT={id:{lbl_folder:'4. Lokasi Folder Media',sub_folder:'Otomatis diingat saat aplikasi dibuka ulang',btn_pick_folder:'Pilih Folder',lbl_lang:'5. Bahasa Aplikasi',lbl_bg:'6. Background & Notifikasi',btn_save:'Simpan Pengaturan',btn_save_short:'Simpan'},en:{lbl_folder:'4. Media Folder Location',sub_folder:'Automatically remembered on restart',btn_pick_folder:'Select Folder',lbl_lang:'5. App Language',lbl_bg:'6. Background & Notification',btn_save:'Save Settings',btn_save_short:'Save'},ms:{lbl_folder:'4. Lokasi Folder Media',sub_folder:'Diingati secara automatik',btn_pick_folder:'Pilih Folder',lbl_lang:'5. Bahasa Aplikasi',lbl_bg:'6. Latar Belakang & Notifikasi',btn_save:'Simpan Tetapan',btn_save_short:'Simpan'}};
function applyLanguage(l){const d=I18N_DICT[l]||I18N_DICT.id;document.querySelectorAll('[data-i18n]').forEach(el=>{if(d[el.getAttribute('data-i18n')])el.innerText=d[el.getAttribute('data-i18n')];});}
document.getElementById('langSelect').addEventListener('change',e=>{localStorage.setItem('pk_lang',e.target.value);applyLanguage(e.target.value);});

window.addEventListener('DOMContentLoaded',async()=>{
    setTimeout(()=>{syncSystemServices();updateRouteLabel();},400);
    const sf=localStorage.getItem('pk_saved_folder');if(sf)document.getElementById('savedFolderName').innerText=sf;
    const sl=localStorage.getItem('pk_lang')||'id';document.getElementById('langSelect').value=sl;applyLanguage(sl);
    const st=JSON.parse(localStorage.getItem('pk_tone_settings')||'null');
    if(st){['musicVol','micVol','micEcho','toneBass','toneMid','toneTreble'].forEach((id,i)=>{const ks=['musicVol','micVol','micEcho','bass','mid','treble'],el=document.getElementById(id);if(el&&st[ks[i]]!==undefined){el.value=st[ks[i]];el.dispatchEvent(new Event('input'));}});}
    const se=JSON.parse(localStorage.getItem('pk_eq_settings')||'null');
    if(se){if(se.music)document.querySelectorAll('input[data-type="music"]').forEach((s,i)=>{if(se.music[i]!==undefined){s.value=se.music[i];s.dispatchEvent(new Event('input'));}});if(se.mic)document.querySelectorAll('input[data-type="mic"]').forEach((s,i)=>{if(se.mic[i]!==undefined){s.value=se.mic[i];s.dispatchEvent(new Event('input'));}});}
    
    const savedMeta = JSON.parse(localStorage.getItem("pk_playlist_meta") || "[]");
    if (savedMeta.length && playlistData.length === 0) {
        playlistData = savedMeta.map(x => ({ id: x.id, name: x.name, type: x.type, url: "" }));
        renderPlaylist();
    }
});

// 1. Notifikasi Dasar Bersih (Tanpa teks https://localhost)
window.alert = function(msg) {
    let toast = document.getElementById('customAppToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'customAppToast';
        toast.className = 'app-toast';
        document.body.appendChild(toast);
    }
    toast.innerText = msg;
    toast.classList.add('show');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
};

// 2. DSP Noise Cancelling (Peredam Desis Output & Mic)
let hissLowPassFilter = null;
function applyNoiseCancelDSP() {
    const isOn = document.getElementById('toggleNoiseCancel').checked;
    const lvl = parseInt(document.getElementById('noiseCancelLevel').value, 10);
    document.getElementById('valNoiseCancel').innerText = isOn ? lvl + '%' : 'OFF';
    if (audioCtx && trebleFilter) {
        if (!hissLowPassFilter) {
            hissLowPassFilter = audioCtx.createBiquadFilter();
            hissLowPassFilter.type = 'lowpass';
            hissLowPassFilter.Q.value = 0.7;
            try {
                trebleFilter.disconnect();
                trebleFilter.connect(hissLowPassFilter);
                hissLowPassFilter.connect(audioCtx.destination);
            } catch (e) {}
        }
        hissLowPassFilter.frequency.value = isOn ? Math.max(4500, 18000 - (lvl * 125)) : 22000;
    }
}
document.getElementById('toggleNoiseCancel').addEventListener('change', applyNoiseCancelDSP);
document.getElementById('noiseCancelLevel').addEventListener('input', applyNoiseCancelDSP);

document.getElementById('btnSaveTone').addEventListener('click', () => {
    localStorage.setItem('pk_nc_settings', JSON.stringify({
        enabled: document.getElementById('toggleNoiseCancel').checked,
        level: document.getElementById('noiseCancelLevel').value
    }));
});

// 3. Detail Lokasi Folder Lengkap
document.getElementById('folderSelectInput').addEventListener('change', (e) => {
    const all = Array.from(e.target.files);
    const mo = all.filter(f => (f.type && (f.type.startsWith('audio/') || f.type.startsWith('video/'))) || MEDIA_EXT_OK.test(f.name));
    if (!mo.length) return;
    let vidCount = 0, audCount = 0, totalBytes = 0;
    mo.forEach(f => {
        totalBytes += f.size || 0;
        const isV = (f.type && f.type.startsWith('video/')) || /\.(mp4|mkv|webm|avi|mov|3gp|ts)$/i.test(f.name);
        if (isV) vidCount++; else audCount++;
    });
    const rp = mo[0].webkitRelativePath || '';
    const folderName = rp.includes('/') ? rp.split('/')[0] : 'Folder Media Terpilih';
    const subPath = rp.includes('/') ? rp.substring(0, rp.lastIndexOf('/')) : folderName;
    const sizeMB = (totalBytes / (1024 * 1024)).toFixed(1);
    const detailText = 'Lokasi: /Internal Storage/' + subPath + '\nIsi: ' + vidCount + ' Video, ' + audCount + ' Audio (' + sizeMB + ' MB)';
    localStorage.setItem('pk_saved_folder', '📁 ' + folderName);
    localStorage.setItem('pk_saved_folder_detail', detailText);
    document.getElementById('savedFolderName').innerText = '📁 ' + folderName;
    document.getElementById('savedFolderDetail').innerText = detailText;
});

// 4. Kamus 16 Bahasa Internasional & Daerah
const FULL_I18N = {
    id: { lbl_folder: '4. Lokasi Folder Media', btn_pick_folder: 'Pilih Folder', lbl_lang: '5. Bahasa Aplikasi', lbl_bg: '6. Background & Notifikasi', lbl_nc: 'Noise Cancelling (Peredam Desis)', nc_title: 'Aktifkan Peredam Noise', nc_sub: 'Redam desis latar pada audio & mic', nc_level: 'Tingkat Peredam Noise', btn_save: 'Simpan Pengaturan', btn_save_short: 'Simpan' },
    en: { lbl_folder: '4. Media Folder Location', btn_pick_folder: 'Select Folder', lbl_lang: '5. App Language', lbl_bg: '6. Background & Notification', lbl_nc: 'Noise Cancelling (Hiss Filter)', nc_title: 'Enable Noise Reduction', nc_sub: 'Reduce background hiss on audio & mic', nc_level: 'Noise Reduction Level', btn_save: 'Save Settings', btn_save_short: 'Save' },
    ms: { lbl_folder: '4. Lokasi Folder Media', btn_pick_folder: 'Pilih Folder', lbl_lang: '5. Bahasa Aplikasi', lbl_bg: '6. Latar Belakang & Notifikasi', lbl_nc: 'Pembatalan Hingar (Noise Cancel)', nc_title: 'Aktifkan Penapis Hingar', nc_sub: 'Kurangkan bunyi desis pada audio & mic', nc_level: 'Tahap Penapis Hingar', btn_save: 'Simpan Tetapan', btn_save_short: 'Simpan' },
    ar: { lbl_folder: '4. موقع مجلد الوسائط', btn_pick_folder: 'اختر مجلد', lbl_lang: '5. لغة التطبيق', lbl_bg: '6. الخلفية والإشعارات', lbl_nc: 'إلغاء الضوضاء', nc_title: 'تفعيل تقليل الضوضاء', nc_sub: 'تقليل التشويش في الصوت والميكروفون', nc_level: 'مستوى تقليل الضوضاء', btn_save: 'حفظ الإعدادات', btn_save_short: 'حفظ' },
    zh: { lbl_folder: '4. 媒体文件夹位置', btn_pick_folder: '选择文件夹', lbl_lang: '5. 应用语言', lbl_bg: '6. 后台与通知', lbl_nc: '智能降噪 (Noise Cancelling)', nc_title: '开启降噪功能', nc_sub: '消除音频和麦克风背景底噪', nc_level: '降噪强度', btn_save: '保存设置', btn_save_short: '保存' },
    ja: { lbl_folder: '4. メディアフォルダの場所', btn_pick_folder: 'フォルダ選択', lbl_lang: '5. アプリの言語', lbl_bg: '6. バックグラウンドと通知', lbl_nc: 'ノイズキャンセリング', nc_title: 'ノイズ低減を有効化', nc_sub: '音声とマイクの雑音を低減', nc_level: 'ノイズ低減レベル', btn_save: '設定を保存', btn_save_short: '保存' },
    ko: { lbl_folder: '4. 미디어 폴더 위치', btn_pick_folder: '폴더 선택', lbl_lang: '5. 앱 언어', lbl_bg: '6. 백그라운드 및 알림', lbl_nc: '노이즈 캔슬링', nc_title: '노이즈 감소 활성화', nc_sub: '오디오 및 마이크 배경 잡음 제거', nc_level: '노이즈 감소 수준', btn_save: '설정 저장', btn_save_short: '저장' },
    es: { lbl_folder: '4. Ubicación de Carpeta', btn_pick_folder: 'Elegir Carpeta', lbl_lang: '5. Idioma de la App', lbl_bg: '6. Segundo Plano y Notificaciones', lbl_nc: 'Cancelación de Ruido', nc_title: 'Activar Reducción de Ruido', nc_sub: 'Reduce el ruido de fondo en audio y mic', nc_level: 'Nivel de Reducción', btn_save: 'Guardar Ajustes', btn_save_short: 'Guardar' },
    fr: { lbl_folder: '4. Emplacement du Dossier', btn_pick_folder: 'Choisir Dossier', lbl_lang: '5. Langue de l’Application', lbl_bg: '6. Arrière-plan et Notifications', lbl_nc: 'Réduction de Bruit', nc_title: 'Activer la Réduction de Bruit', nc_sub: 'Réduit le souffle sur audio et micro', nc_level: 'Niveau de Réduction', btn_save: 'Enregistrer', btn_save_short: 'Sauver' },
    de: { lbl_folder: '4. Medienordner-Speicherort', btn_pick_folder: 'Ordner wählen', lbl_lang: '5. App-Sprache', lbl_bg: '6. Hintergrund & Benachrichtigungen', lbl_nc: 'Rauschunterdrückung', nc_title: 'Rauschfilter aktivieren', nc_sub: 'Hintergrundrauschen reduzieren', nc_level: 'Filterstärke', btn_save: 'Einstellungen speichern', btn_save_short: 'Speichern' },
    ru: { lbl_folder: '4. Папка с медиафайлами', btn_pick_folder: 'Выбрать папку', lbl_lang: '5. Язык приложения', lbl_bg: '6. Фон и уведомления', lbl_nc: 'Шумоподавление', nc_title: 'Включить шумоподавление', nc_sub: 'Убрать фоновый шум звука и микрофона', nc_level: 'Уровень подавления', btn_save: 'Сохранить настройки', btn_save_short: 'Сохранить' },
    hi: { lbl_folder: '4. मीडिया फ़ोल्डर स्थान', btn_pick_folder: 'फ़ोल्डर चुनें', lbl_lang: '5. ऐप की भाषा', lbl_bg: '6. बैकग्राउंड और सूचनाएं', lbl_nc: 'नॉइज़ कैंसलिंग', nc_title: 'नॉइज़ रिडक्शन चालू करें', nc_sub: 'ऑडियो और माइक का शोर कम करें', nc_level: 'शोर कम करने का स्तर', btn_save: 'सेटिंग्स सहेजें', btn_save_short: 'सहेजें' },
    pt: { lbl_folder: '4. Local da Pasta de Mídia', btn_pick_folder: 'Escolher Pasta', lbl_lang: '5. Idioma do Aplicativo', lbl_bg: '6. Segundo Plano e Notificações', lbl_nc: 'Cancelamento de Ruído', nc_title: 'Ativar Redução de Ruído', nc_sub: 'Reduz chiado no áudio e microfone', nc_level: 'Nível de Redução', btn_save: 'Salvar Configurações', btn_save_short: 'Salvar' },
    th: { lbl_folder: '4. ตำแหน่งโฟลเดอร์สื่อ', btn_pick_folder: 'เลือกโฟลเดอร์', lbl_lang: '5. ภาษาของแอป', lbl_bg: '6. พื้นหลังและการแจ้งเตือน', lbl_nc: 'ตัดเสียงรบกวน (Noise Cancel)', nc_title: 'เปิดใช้งานการลดเสียงรบกวน', nc_sub: 'ลดเสียงซ่าในเสียงเพลงและไมค์', nc_level: 'ระดับการลดเสียงรบกวน', btn_save: 'บันทึกการตั้งค่า', btn_save_short: 'บันทึก' },
    vi: { lbl_folder: '4. Vị trí Thư mục Media', btn_pick_folder: 'Chọn Thư mục', lbl_lang: '5. Ngôn ngữ Ứng dụng', lbl_bg: '6. Chạy nền & Thông báo', lbl_nc: 'Khử tiếng ồn (Noise Cancel)', nc_title: 'Bật Khử tiếng ồn', nc_sub: 'Giảm tiếng sôi nền trên nhạc & mic', nc_level: 'Mức độ khử ồn', btn_save: 'Lưu Cài đặt', btn_save_short: 'Lưu' },
    jv: { lbl_folder: '4. Panggonan Folder Media', btn_pick_folder: 'Pilih Folder', lbl_lang: '5. Basa Aplikasi', lbl_bg: '6. Latar Mburi & Notifikasi', lbl_nc: 'Peredam Swara Kemresek', nc_title: 'Aktifake Peredam Noise', nc_sub: 'Ngurangi swara desis ing audio & mic', nc_level: 'Tingkat Peredam Noise', btn_save: 'Simpen Setelan', btn_save_short: 'Simpen' }
};

applyLanguage = function(l) {
    const d = FULL_I18N[l] || FULL_I18N.id;
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const k = el.getAttribute('data-i18n');
        if (d[k]) el.innerText = d[k];
    });
};

window.addEventListener('DOMContentLoaded', () => {
    const ncSaved = JSON.parse(localStorage.getItem('pk_nc_settings') || 'null');
    if (ncSaved) {
        document.getElementById('toggleNoiseCancel').checked = ncSaved.enabled;
        document.getElementById('noiseCancelLevel').value = ncSaved.level;
    }
    
    const sf = localStorage.getItem('pk_saved_folder');
    const sfd = localStorage.getItem('pk_saved_folder_detail');
    if (sf) document.getElementById('savedFolderName').innerText = sf;
    if (sfd) document.getElementById('savedFolderDetail').innerText = sfd;
    const sl = localStorage.getItem('pk_lang') || 'id';
    document.getElementById('langSelect').value = sl;
    applyLanguage(sl);
});

// =========================================================
// PERBAIKAN SUBTITLE TOGGLE, SLIDER HALUS & DETAIL FOLDER
// =========================================================

// 1. Tombol Subtitle: Klik saat OFF -> cari file; Klik saat ON -> langsung matikan (OFF)
const btnSub = document.getElementById('btnSubToggle');
const subFileInp = document.getElementById('subInput');

if (btnSub && subFileInp) {
    btnSub.addEventListener('click', (e) => {
        e.stopPropagation();
        if (btnSub.classList.contains('active-chip')) {
            // Matikan subtitle langsung
            Array.from(mediaElement.querySelectorAll('track')).forEach(t => t.remove());
            if (mediaElement.textTracks) {
                for (let i = 0; i < mediaElement.textTracks.length; i++) {
                    mediaElement.textTracks[i].mode = 'disabled';
                }
            }
            btnSub.innerText = 'Sub: OFF';
            btnSub.classList.remove('active-chip');
            subFileInp.value = '';
        } else {
            // Buka pemilih file subtitle
            subFileInp.click();
        }
    });

    subFileInp.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = (ev) => {
            let c = ev.target.result;
            if (f.name.toLowerCase().endsWith('.srt')) {
                c = 'WEBVTT\n\n' + c.replace(/\r+/g, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
            }
            Array.from(mediaElement.querySelectorAll('track')).forEach(t => t.remove());
            const tr = document.createElement('track');
            tr.kind = 'subtitles';
            tr.label = 'Sub';
            tr.srclang = 'id';
            tr.src = URL.createObjectURL(new Blob([c], { type: 'text/vtt' }));
            tr.default = true;
            mediaElement.appendChild(tr);
            if (mediaElement.textTracks && mediaElement.textTracks[0]) {
                mediaElement.textTracks[0].mode = 'showing';
            }
            btnSub.innerText = 'Sub: ON';
            btnSub.classList.add('active-chip');
        };
        r.readAsText(f);
    });
}

// 2. Cegah terjemahan bahasa menimpa teks detail folder yang sudah dipilih
const origApplyLang = applyLanguage;
applyLanguage = function(l) {
    origApplyLang(l);
    const savedDetail = localStorage.getItem('pk_saved_folder_detail');
    const detailEl = document.getElementById('savedFolderDetail');
    if (savedDetail && detailEl) {
        detailEl.innerText = savedDetail;
    }
};

// 3. Tampilkan detail lokasi & tempat folder secara langsung dan simpan permanen
document.getElementById('folderSelectInput').addEventListener('change', (e) => {
    const all = Array.from(e.target.files);
    const mo = all.filter(f => (f.type && (f.type.startsWith('audio/') || f.type.startsWith('video/'))) || MEDIA_EXT_OK.test(f.name));
    if (!mo.length) return;

    let vidCount = 0, audCount = 0, totalBytes = 0;
    mo.forEach(f => {
        totalBytes += f.size || 0;
        const isV = (f.type && f.type.startsWith('video/')) || /\.(mp4|mkv|webm|avi|mov|3gp|ts)$/i.test(f.name);
        if (isV) vidCount++; else audCount++;
    });

    const rp = mo[0].webkitRelativePath || '';
    const folderName = rp.includes('/') ? rp.split('/')[0] : 'Folder Media Terpilih';
    const subPath = rp.includes('/') ? rp.substring(0, rp.lastIndexOf('/')) : folderName;
    const sizeMB = (totalBytes / (1024 * 1024)).toFixed(1);
    const detailText = 'Lokasi: /storage/emulated/0/' + subPath + '\nIsi: ' + vidCount + ' Video, ' + audCount + ' Audio (' + sizeMB + ' MB)';

    localStorage.setItem('pk_saved_folder', '📁 ' + folderName);
    localStorage.setItem('pk_saved_folder_detail', detailText);

    const nameEl = document.getElementById('savedFolderName');
    const detailEl = document.getElementById('savedFolderDetail');
    if (nameEl) nameEl.innerText = '📁 ' + folderName;
    if (detailEl) detailEl.innerText = detailText;
});

// Pastikan detail folder langsung muncul saat tab Setting dibuka atau aplikasi dinyalakan ulang
setInterval(() => {
    const sf = localStorage.getItem('pk_saved_folder');
    const sfd = localStorage.getItem('pk_saved_folder_detail');
    const nameEl = document.getElementById('savedFolderName');
    const detailEl = document.getElementById('savedFolderDetail');
    if (sf && nameEl && nameEl.innerText !== sf) nameEl.innerText = sf;
    if (sfd && detailEl && detailEl.innerText !== sfd) detailEl.innerText = sfd;
}, 800);

// =========================================================
// PEMISAHAN FUNGSI MANDIRI PER TOMBOL INPUT & OUTPUT
// =========================================================
document.querySelectorAll('#micRouteGroup .route-card').forEach(btn => {
    btn.addEventListener('click', () => {
        const mode = btn.dataset.mic;
        if (!window.AndroidAudio) return;
        if (mode === 'hp' && window.AndroidAudio.setInputMicHP) window.AndroidAudio.setInputMicHP();
        if (mode === 'jack' && window.AndroidAudio.setInputMicJack) window.AndroidAudio.setInputMicJack();
        if (mode === 'bt' && window.AndroidAudio.setInputMicBluetooth) window.AndroidAudio.setInputMicBluetooth();
    });
});

document.querySelectorAll('#outRouteGroup .route-card').forEach(btn => {
    btn.addEventListener('click', () => {
        const mode = btn.dataset.out;
        if (!window.AndroidAudio) return;
        if (mode === 'speaker' && window.AndroidAudio.setOutputSpeakerHP) window.AndroidAudio.setOutputSpeakerHP();
        if (mode === 'jack' && window.AndroidAudio.setOutputJackKabel) window.AndroidAudio.setOutputJackKabel();
        if (mode === 'bt' && window.AndroidAudio.setOutputBluetooth) window.AndroidAudio.setOutputBluetooth();
    });
});

// Isi tahun copyright secara otomatis sesuai jam perangkat
const yearEl = document.getElementById('autoYear');
if (yearEl) yearEl.innerText = new Date().getFullYear();
