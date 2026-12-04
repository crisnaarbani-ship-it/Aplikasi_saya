let isRecordingMP3=false,isPausedMP3=false,recSeconds=0,recTimerInterval=null;
let savedRecordings=JSON.parse(localStorage.getItem('pk_saved_recs_list')||'[]');

const srcGrp=document.getElementById('recSourceGroup'); if(srcGrp) srcGrp.style.display='none';

function formatRecDuration(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}

function updateRecUIState(st){
    const dot=document.getElementById('recDot'),badge=document.getElementById('recLiveBadge'),bStart=document.getElementById('btnRecStart'),bPause=document.getElementById('btnRecPause'),bStop=document.getElementById('btnRecStop');
    if(st==='recording'){dot.classList.add('recording');badge.innerText='MEREKAM OUTPUT...';badge.classList.add('active');bStart.disabled=true;bPause.disabled=false;bPause.innerText='❚❚ Jeda';bStop.disabled=false;}
    else if(st==='paused'){dot.classList.remove('recording');badge.innerText='DIJEDA';bPause.innerText='▶ Lanjut';}
    else{dot.classList.remove('recording');badge.innerText='SIAP REKAM';badge.classList.remove('active');bStart.disabled=false;bPause.disabled=true;bPause.innerText='❚❚ Jeda';bStop.disabled=true;}
}

function renderRecordingsList(){
    const ul=document.getElementById('recordingsList'),lbl=document.getElementById('recCountLabel');if(!ul)return;
    if(lbl)lbl.innerText=savedRecordings.length+' File';ul.innerHTML='';
    if(!savedRecordings.length){ul.innerHTML='<li style="justify-content:center;color:var(--text-muted);font-size:.8rem;">Belum ada hasil rekaman tersimpan.</li>';return;}
    savedRecordings.forEach((rec,idx)=>{
        const li=document.createElement('li');li.className='rec-item-card';
        li.innerHTML=`<div class="rec-item-top"><span class="rec-item-title">🎵 ${rec.name}</span><span class="rec-item-meta">${rec.duration} • ${rec.sizeText}</span></div>`;
        const act=document.createElement('div');act.className='rec-item-actions';
        const bPlay=document.createElement('button');bPlay.innerHTML='▶ Putar';bPlay.style.color='var(--accent)';
        bPlay.onclick=()=>{initAudioEngine();if(audioCtx.state==='suspended')audioCtx.resume();mediaElement.src=rec.uri;document.getElementById('trackTitle').innerText='🎵 '+rec.name;document.getElementById('videoPlaceholder').style.display='flex';mediaElement.play();setPlayIcon(true);};
        const bRen=document.createElement('button');bRen.innerHTML='✎ Nama';
        bRen.onclick=()=>{const n=prompt('Nama tampilan baru:',rec.name);if(n&&n.trim()){rec.name=n.trim();localStorage.setItem('pk_saved_recs_list',JSON.stringify(savedRecordings));renderRecordingsList();}};
        const bInfo=document.createElement('button');bInfo.innerHTML='📁 Lokasi';bInfo.style.color='var(--success)';
        bInfo.onclick=()=>alert('Tersimpan di Memori HP:\nFolder Music / ProKaraoke /\n' + rec.name);
        const bDel=document.createElement('button');bDel.innerHTML='✕ Hapus';bDel.style.color='var(--danger)';
        bDel.onclick=()=>{savedRecordings.splice(idx,1);localStorage.setItem('pk_saved_recs_list',JSON.stringify(savedRecordings));renderRecordingsList();};
        act.append(bPlay,bRen,bInfo,bDel);li.appendChild(act);ul.appendChild(li);
    });
}

window.onInternalRecStarted=function(){
    isRecordingMP3=true;isPausedMP3=false;recSeconds=0;document.getElementById('recTimerText').innerText='00:00';
    clearInterval(recTimerInterval);recTimerInterval=setInterval(()=>{if(isRecordingMP3&&!isPausedMP3){recSeconds++;document.getElementById('recTimerText').innerText=formatRecDuration(recSeconds);}},1000);
    updateRecUIState('recording');
};

window.onInternalRecFinished=function(res){
    updateRecUIState('stopped');
    if(!res||res.startsWith('ERR:')){
        return alert('Gagal menyimpan rekaman (' + (res||'Kosong') + '). Pastikan lagu diputar atau MIC ON saat merekam.');
    }
    const parts=res.split('|');
    const item={uri:parts[0],name:parts[1]||'Rec_Karaoke.wav',sizeText:parts[2]||'Audio',duration:formatRecDuration(recSeconds)};
    savedRecordings.unshift(item);
    localStorage.setItem('pk_saved_recs_list',JSON.stringify(savedRecordings));
    renderRecordingsList();
    alert('Rekaman berhasil disimpan ke folder:\nMusic/ProKaraoke/' + item.name);
};

document.getElementById('btnRecStart')?.addEventListener('click',()=>{if(window.AndroidAudio&&window.AndroidAudio.requestInternalRecordStart)window.AndroidAudio.requestInternalRecordStart();else alert('Hanya berjalan di APK Android.');});
document.getElementById('btnRecPause')?.addEventListener('click',()=>{if(!isRecordingMP3)return;isPausedMP3=!isPausedMP3;if(window.AndroidAudio&&window.AndroidAudio.setInternalRecordPaused)window.AndroidAudio.setInternalRecordPaused(isPausedMP3);updateRecUIState(isPausedMP3?'paused':'recording');});
document.getElementById('btnRecStop')?.addEventListener('click',()=>{if(!isRecordingMP3)return;isRecordingMP3=false;isPausedMP3=false;clearInterval(recTimerInterval);document.getElementById('recLiveBadge').innerText='MENYIMPAN...';if(window.AndroidAudio&&window.AndroidAudio.stopInternalRecordAndDeliver)window.AndroidAudio.stopInternalRecordAndDeliver();});

window.addEventListener('DOMContentLoaded',renderRecordingsList);
