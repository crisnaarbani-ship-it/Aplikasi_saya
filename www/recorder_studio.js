let isRecordingMP3=false,isPausedMP3=false,recSeconds=0,recTimerInterval=null,recSourceMode='mix';
let recScriptNode=null,recMixBus=null,mp3Encoder=null,mp3DataChunks=[],recMicStream=null,recMicNode=null,savedRecordings=[];

document.querySelectorAll('#recSourceGroup .route-card').forEach(c=>{c.addEventListener('click',()=>{if(isRecordingMP3)return alert('Hentikan rekaman dulu.');document.querySelectorAll('#recSourceGroup .route-card').forEach(x=>x.classList.remove('active'));c.classList.add('active');recSourceMode=c.dataset.recsrc;});});

function formatRecDuration(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}

function updateRecUIState(st){
    const dot=document.getElementById('recDot'),badge=document.getElementById('recLiveBadge'),bStart=document.getElementById('btnRecStart'),bPause=document.getElementById('btnRecPause'),bStop=document.getElementById('btnRecStop');
    if(st==='recording'){dot.classList.add('recording');badge.innerText='MEREKAM MP3...';badge.classList.add('active');bStart.disabled=true;bPause.disabled=false;bPause.innerText='❚❚ Jeda';bStop.disabled=false;}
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

function floatTo16BitPCM(inp){const out=new Int16Array(inp.length);for(let i=0;i<inp.length;i++){const s=Math.max(-1,Math.min(1,inp[i]));out[i]=s<0?s*0x8000:s*0x7FFF;}return out;}

document.getElementById('btnRecStart')?.addEventListener('click',async()=>{
    try{
        if(typeof lamejs==='undefined')return alert('Encoder MP3 belum siap.');
        initAudioEngine();if(audioCtx.state==='suspended')await audioCtx.resume();
        mp3Encoder=new lamejs.Mp3Encoder(1,audioCtx.sampleRate||44100,128);mp3DataChunks=[];
        recMixBus=audioCtx.createGain();recMixBus.gain.value=1.0;
        if(recSourceMode==='mix'){if(typeof masterGainNode!=='undefined'&&masterGainNode)masterGainNode.connect(recMixBus);else if(trebleFilter)trebleFilter.connect(recMixBus);}
        try{recMicStream=await navigator.mediaDevices.getUserMedia({audio:true});recMicNode=audioCtx.createMediaStreamSource(recMicStream);recMicNode.connect(recMixBus);}catch(e){}
        recScriptNode=audioCtx.createScriptProcessor(4096,1,1);
        recScriptNode.onaudioprocess=e=>{if(!isRecordingMP3||isPausedMP3)return;const buf=mp3Encoder.encodeBuffer(floatTo16BitPCM(e.inputBuffer.getChannelData(0)));if(buf.length>0)mp3DataChunks.push(buf);};
        recMixBus.connect(recScriptNode);recScriptNode.connect(audioCtx.destination);
        isRecordingMP3=true;isPausedMP3=false;recSeconds=0;document.getElementById('recTimerText').innerText='00:00';
        clearInterval(recTimerInterval);recTimerInterval=setInterval(()=>{if(isRecordingMP3&&!isPausedMP3){recSeconds++;document.getElementById('recTimerText').innerText=formatRecDuration(recSeconds);}},1000);
        updateRecUIState('recording');
    }catch(err){alert('Gagal merekam MP3: '+err.message);}
});

document.getElementById('btnRecPause')?.addEventListener('click',()=>{if(!isRecordingMP3)return;isPausedMP3=!isPausedMP3;updateRecUIState(isPausedMP3?'paused':'recording');});

document.getElementById('btnRecStop')?.addEventListener('click',async()=>{
    if(!isRecordingMP3)return;isRecordingMP3=false;isPausedMP3=false;clearInterval(recTimerInterval);
    if(recScriptNode){try{recScriptNode.disconnect();}catch(e){}recScriptNode=null;}
    if(recMixBus){try{recMixBus.disconnect();}catch(e){}recMixBus=null;}
    if(recMicNode){try{recMicNode.disconnect();}catch(e){}recMicNode=null;}
    if(recMicStream){recMicStream.getTracks().forEach(t=>t.stop());recMicStream=null;}
    const endBuf=mp3Encoder.flush();if(endBuf.length>0)mp3DataChunks.push(endBuf);
    const blob=new Blob(mp3DataChunks,{type:'audio/mp3'}),url=URL.createObjectURL(blob);
    const raw=(document.getElementById('trackTitle')?.innerText||'Karaoke').replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,22).trim()||'Karaoke';
    const now=new Date(),recName='Rec_'+raw+'_'+String(now.getHours()).padStart(2,'0')+String(now.getMinutes()).padStart(2,'0');
    const kb=Math.max(1,Math.round(blob.size/1024)),sizeText=kb>1024?(kb/1024).toFixed(1)+' MB':kb+' KB';
    const item={id:'rec_'+Date.now(),name:recName,duration:formatRecDuration(recSeconds),sizeText,blob};
    await saveRecordingToDB(item);savedRecordings.unshift({...item,url});renderRecordingsList();updateRecUIState('stopped');
    alert('Tersimpan: '+recName+'.mp3');
});

window.addEventListener('DOMContentLoaded',async()=>{
    const db=await openRecDB();if(db)db.transaction('recs','readonly').objectStore('recs').getAll().onsuccess=e=>{savedRecordings=(e.target.result||[]).reverse().map(x=>({...x,url:URL.createObjectURL(x.blob)}));renderRecordingsList();};
});
