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

let mediaDB=null;
function openMediaDB(){return new Promise(res=>{const r=indexedDB.open('ProKaraokeDB',1);r.onupgradeneeded=e=>{if(!e.target.result.objectStoreNames.contains('tracks'))e.target.result.createObjectStore('tracks',{keyPath:'id'});};r.onsuccess=e=>{mediaDB=e.target.result;res(mediaDB);};r.onerror=()=>res(null);});}
async function saveTrackToDB(id,name,type,blob){if(!mediaDB)await openMediaDB();if(mediaDB)mediaDB.transaction('tracks','readwrite').objectStore('tracks').put({id,name,type,blob});}
async function removeTrackFromDB(id){if(!mediaDB)await openMediaDB();if(mediaDB)mediaDB.transaction('tracks','readwrite').objectStore('tracks').delete(id);}

function renderPlaylist(){const ul=document.getElementById('playlist');ul.innerHTML='';playlistData.forEach((it,i)=>{const li=document.createElement('li');li.className=i===currentTrackIndex?'playing':'';const sp=document.createElement('span');sp.className='track-name-span';sp.innerText=(it.type.includes('video')?'[VIDEO] ':'[AUDIO] ')+it.name;sp.onclick=()=>loadTrack(i);const del=document.createElement('button');del.className='btn-del-track';del.innerText='✕';del.onclick=async e=>{e.stopPropagation();const rm=playlistData.splice(i,1)[0];if(rm&&rm.id)await removeTrackFromDB(rm.id);if(currentTrackIndex>=playlistData.length)currentTrackIndex=Math.max(0,playlistData.length-1);renderPlaylist();};li.appendChild(sp);li.appendChild(del);ul.appendChild(li);});}

document.getElementById('fileInput').addEventListener('change',async e=>{const files=Array.from(e.target.files);for(const f of files){const id='trk_'+Date.now()+'_'+Math.random().toString(36).slice(2,7);await saveTrackToDB(id,f.name,f.type||'audio/mpeg',f);playlistData.push({id,name:f.name,url:URL.createObjectURL(f),type:f.type||'audio/mpeg'});}renderPlaylist();});

const MEDIA_EXT_OK=/\.(mp3|wav|ogg|m4a|aac|flac|opus|wma|mp4|mkv|webm|avi|mov|3gp|ts)$/i;
document.getElementById('folderSelectInput').addEventListener('change',async e=>{const all=Array.from(e.target.files),mo=all.filter(f=>(f.type&&(f.type.startsWith('audio/')||f.type.startsWith('video/')))||MEDIA_EXT_OK.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name));if(!mo.length)return alert('Tidak ada file audio/video.');const rp=mo[0].webkitRelativePath||'',fn=rp.includes('/')?rp.split('/')[0]:'Folder ('+mo.length+' file)';localStorage.setItem('pk_saved_folder',fn+' ('+mo.length+' media)');document.getElementById('savedFolderName').innerText=localStorage.getItem('pk_saved_folder');for(const f of mo){const id='fld_'+f.name+'_'+f.size,iv=(f.type&&f.type.startsWith('video/'))||/\.(mp4|mkv|webm|avi|mov|3gp|ts)$/i.test(f.name),mm=iv?'video/mp4':'audio/mpeg';await saveTrackToDB(id,f.name,mm,f);if(!playlistData.some(p=>p.id===id))playlistData.push({id,name:f.name,url:URL.createObjectURL(f),type:mm});}renderPlaylist();alert('Folder disimpan ('+mo.length+' file).');});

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
    await openMediaDB();if(mediaDB){mediaDB.transaction('tracks','readonly').objectStore('tracks').getAll().onsuccess=e=>{const its=e.target.result||[];if(its.length){playlistData=its.map(x=>({id:x.id,name:x.name,type:x.type,url:URL.createObjectURL(x.blob)}));renderPlaylist();mediaElement.src=playlistData[0].url;document.getElementById('trackTitle').innerText=playlistData[0].name;document.getElementById('videoPlaceholder').style.display=playlistData[0].type.includes('video')?'none':'flex';}};}
});
