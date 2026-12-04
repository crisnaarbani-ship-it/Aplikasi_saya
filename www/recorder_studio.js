let isRecordingMP3=false,isPausedMP3=false,recSeconds=0,recTimerInterval=null,recSourceMode='mix';
let recScriptNode=null,recMixBus=null,mp3Encoder=null,mp3DataChunks=[],recMicStream=null,recMicNode=null,savedRecordings=[];

document.querySelectorAll('#recSourceGroup .route-card').forEach(c=>{c.addEventListener('click',()=>{if(isRecordingMP3)return alert('Hentikan rekaman dulu.');document.querySelectorAll('#recSourceGroup .route-card').forEach(x=>x.classList.remove('active'));c.classList.add('active');recSourceMode=c.dataset.recsrc;});});

function formatRecDuration(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}

function updateRecUIState(st){
    const dot=document.getElementById('recDot'),badge=document.getElementById('recLiveBadge'),bStart=document.getElementById('btnRecStart'),bPause=document.getElementById('btnRecPause'),bStop=document.getElementById('btnRecStop');
    if(st==='recording'){dot.classList.add('recording');badge.innerText='MEREKAM MP3...';badge.classList.add('active');bStart.disabled=true;bPause.disabled=false;bPause.innerText='Jeda';bStop.disabled=false;}
    else if(st==='paused'){dot.classList.remove('recording');badge.innerText='DIJEDA';bPause.innerText='Lanjut';}
    else{dot.classList.remove('recording');badge.innerText='SIAP REKAM';badge.classList.remove('active');bStart.disabled=false;bPause.disabled=true;bPause.innerText='Jeda';bStop.disabled=true;}
}

function openRecDB(){return new Promise(res=>{const r=indexedDB.open('ProKaraokeRecDB',1);r.onupgradeneeded=e=>{if(!e.target.result.objectStoreNames.contains('recs'))e.target.result.createObjectStore('recs',{keyPath:'id'});};r.onsuccess=e=>res(e.target.result);r.onerror=()=>res(null);});}
async function saveRecordingToDB(o){const db=await openRecDB();if(db)db.transaction('recs','readwrite').objectStore('recs').put(o);}
async function deleteRecordingFromDB(id){const db=await openRecDB();if(db)db.transaction('recs','readwrite').objectStore('recs').delete(id);}

function renderRecordingsList(){
    const ul=document.getElementById('recordingsList'),lbl=document.getElementById('recCountLabel');if(!ul)return;
    if(lbl)lbl.innerText=savedRecordings.length+' File MP3';ul.innerHTML='';
    if(!savedRecordings.length){ul.innerHTML='<li style="justify-content:center;color:var(--text-muted);font-size:.8rem;">Belum ada hasil rekaman MP3.</li>';return;}
    savedRecordings.forEach((rec,idx)=>{
        const li=document.createElement('li');li.className='rec-item-card';
        li.innerHTML=`<div class="rec-item-top"><span class="rec-item-title">🎵 ${rec.name}.mp3</span><span class="rec-item-meta">${rec.duration} • ${rec.sizeText}</span></div>`;
        const act=document.createElement('div');act.className='rec-item-actions';
        const bPlay=document.createElement('button');bPlay.innerText='▶ Putar';bPlay.style.color='var(--accent)';
        bPlay.onclick=()=>{initAudioEngine();if(audioCtx.state==='suspended')audioCtx.resume();mediaElement.src=rec.url;document.getElementById('trackTitle').innerText='🎵 '+rec.name+'.mp3';document.getElementById('videoPlaceholder').style.display='flex';mediaElement.play();setPlayIcon(true);};
        const bRen=document.createElement('button');bRen.innerText='✎ Nama';
        bRen.onclick=async()=>{const n=prompt('Nama baru (tanpa .mp3):',rec.name);if(n&&n.trim()){rec.name=n.trim().replace(/\.mp3$/i,'');await saveRecordingToDB({id:rec.id,name:rec.name,duration:rec.duration,sizeText:rec.sizeText,blob:rec.blob});renderRecordingsList();}};
        const bDl=document.createElement('button');bDl.innerText='⬇ Unduh MP3';bDl.style.color='var(--success)';
        bDl.onclick=()=>{const a=document.createElement('a');a.href=rec.url;a.download=rec.name+'.mp3';document.body.appendChild(a);a.click();a.remove();alert('Tersimpan: '+rec.name+'.mp3');};
        const bDel=document.createElement('button');bDel.innerText='✕ Hapus';bDel.style.color='var(--danger)';
        bDel.onclick=async()=>{savedRecordings.splice(idx,1);if(rec.url)URL.revokeObjectURL(rec.url);await deleteRecordingFromDB(rec.id);renderRecordingsList();};
        act.append(bPlay,bRen,bDl,bDel);li.appendChild(act);ul.appendChild(li);
    });
}
