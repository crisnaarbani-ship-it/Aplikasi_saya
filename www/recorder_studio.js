let isRecordingMP3=false,isPausedMP3=false,recSeconds=0,recTimerInterval=null,savedRecordings=[];
const srcGrp=document.getElementById('recSourceGroup'); if(srcGrp) srcGrp.style.display='none';

function formatRecDuration(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}

function updateRecUIState(st){
    const dot=document.getElementById('recDot'),badge=document.getElementById('recLiveBadge'),bStart=document.getElementById('btnRecStart'),bPause=document.getElementById('btnRecPause'),bStop=document.getElementById('btnRecStop');
    if(st==='recording'){dot.classList.add('recording');badge.innerText='MEREKAM OUTPUT...';badge.classList.add('active');bStart.disabled=true;bPause.disabled=false;bPause.innerText='❚❚ Jeda';bStop.disabled=false;}
    else if(st==='paused'){dot.classList.remove('recording');badge.innerText='DIJEDA';bPause.innerText='▶ Lanjut';}
    else{dot.classList.remove('recording');badge.innerText='SIAP REKAM';badge.classList.remove('active');bStart.disabled=false;bPause.disabled=true;bPause.innerText='❚❚ Jeda';bStop.disabled=true;}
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
        const bPlay=document.createElement('button');bPlay.innerHTML='▶ Putar';bPlay.style.color='var(--accent)';
        bPlay.onclick=()=>{initAudioEngine();if(audioCtx.state==='suspended')audioCtx.resume();mediaElement.src=rec.url;document.getElementById('trackTitle').innerText='🎵 '+rec.name+'.mp3';document.getElementById('videoPlaceholder').style.display='flex';mediaElement.play();setPlayIcon(true);};
        const bRen=document.createElement('button');bRen.innerHTML='✎ Nama';
        bRen.onclick=async()=>{const n=prompt('Nama baru (tanpa .mp3):',rec.name);if(n&&n.trim()){rec.name=n.trim().replace(/\.mp3$/i,'');await saveRecordingToDB({id:rec.id,name:rec.name,duration:rec.duration,sizeText:rec.sizeText,blob:rec.blob});renderRecordingsList();}};
        const bDl=document.createElement('button');bDl.innerHTML='⬇ Unduh';bDl.style.color='var(--success)';
        bDl.onclick=()=>{const a=document.createElement('a');a.href=rec.url;a.download=rec.name+'.mp3';document.body.appendChild(a);a.click();a.remove();alert('Tersimpan: '+rec.name+'.mp3');};
        const bDel=document.createElement('button');bDel.innerHTML='✕ Hapus';bDel.style.color='var(--danger)';
        bDel.onclick=async()=>{savedRecordings.splice(idx,1);if(rec.url)URL.revokeObjectURL(rec.url);await deleteRecordingFromDB(rec.id);renderRecordingsList();};
        act.append(bPlay,bRen,bDl,bDel);li.appendChild(act);ul.appendChild(li);
    });
}

window.onInternalRecStarted=function(){
    isRecordingMP3=true;isPausedMP3=false;recSeconds=0;document.getElementById('recTimerText').innerText='00:00';
    clearInterval(recTimerInterval);recTimerInterval=setInterval(()=>{if(isRecordingMP3&&!isPausedMP3){recSeconds++;document.getElementById('recTimerText').innerText=formatRecDuration(recSeconds);}},1000);
    updateRecUIState('recording');
};

window.onInternalRecFinished=async function(b64){
    updateRecUIState('stopped');
    if(!b64)return alert('Tidak ada suara output yang terekam.');
    const bin=atob(b64),bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    let finalBlob=new Blob([bytes],{type:'audio/wav'});
    if(typeof lamejs!=='undefined'&&bytes.length>44){
        const pcm16=new Int16Array(bytes.buffer,44,Math.floor((bytes.length-44)/2));
        const enc=new lamejs.Mp3Encoder(1,44100,128),chunks=[];
        for(let i=0;i<pcm16.length;i+=1152){const mb=enc.encodeBuffer(pcm16.subarray(i,i+1152));if(mb.length>0)chunks.push(mb);}
        const end=enc.flush();if(end.length>0)chunks.push(end);
        finalBlob=new Blob(chunks,{type:'audio/mp3'});
    }
    const url=URL.createObjectURL(finalBlob);
    let raw=(document.getElementById('trackTitle')?.innerText||'Karaoke').replace(/^(🎵|\[AUDIO\]|\[VIDEO\])\s*/g,'').replace(/\.[^/.]+$/,'').replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,20).trim()||'Karaoke';
    const now=new Date(),recName='Rec_'+raw+'_'+String(now.getHours()).padStart(2,'0')+String(now.getMinutes()).padStart(2,'0');
    const kb=Math.max(1,Math.round(finalBlob.size/1024)),sizeText=kb>1024?(kb/1024).toFixed(1)+' MB':kb+' KB';
    const item={id:'rec_'+Date.now(),name:recName,duration:formatRecDuration(recSeconds),sizeText,blob:finalBlob};
    await saveRecordingToDB(item);savedRecordings.unshift({...item,url});renderRecordingsList();
    alert('Rekaman MP3 tersimpan: '+recName+'.mp3');
};

document.getElementById("btnRecStart")?.addEventListener("click", () => {
        if (!window.AndroidAudio) {
            return alert("Jembatan AndroidAudio belum terhubung. Tutup paksa aplikasi lalu buka ulang.");
        }
        if (typeof window.AndroidAudio.requestInternalRecordStart === "function") {
            window.AndroidAudio.requestInternalRecordStart();
        } else {
            alert("Metode rekaman internal belum terdaftar di APK ini. Pastikan meng-install APK hasil build terbaru.");
        }
    });
document.getElementById('btnRecPause')?.addEventListener('click',()=>{if(!isRecordingMP3)return;isPausedMP3=!isPausedMP3;if(window.AndroidAudio&&window.AndroidAudio.setInternalRecordPaused)window.AndroidAudio.setInternalRecordPaused(isPausedMP3);updateRecUIState(isPausedMP3?'paused':'recording');});
document.getElementById('btnRecStop')?.addEventListener('click',()=>{if(!isRecordingMP3)return;isRecordingMP3=false;isPausedMP3=false;clearInterval(recTimerInterval);document.getElementById('recLiveBadge').innerText='MENYIMPAN MP3...';if(window.AndroidAudio&&window.AndroidAudio.stopInternalRecordAndDeliver)window.AndroidAudio.stopInternalRecordAndDeliver();});

window.addEventListener('DOMContentLoaded',async()=>{const db=await openRecDB();if(db)db.transaction('recs','readonly').objectStore('recs').getAll().onsuccess=e=>{savedRecordings=(e.target.result||[]).reverse().map(x=>({...x,url:URL.createObjectURL(x.blob)}));renderRecordingsList();};});
// sync build v2
