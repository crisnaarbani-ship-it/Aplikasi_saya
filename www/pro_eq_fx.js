let proMusicFxBuilt=false,subHarmonicFilter=null,limiterNode=null,stageFilter=null;
let widenerSplitter=null,widenerMerger=null,widenerCrossGain=null;
let activeSoundstage='normal',activeVocalChar='natural';

function buildProMusicFxChain(){
    if(proMusicFxBuilt||!audioCtx||!trebleFilter)return;
    try{
        subHarmonicFilter=audioCtx.createBiquadFilter();subHarmonicFilter.type='peaking';subHarmonicFilter.frequency.value=45;subHarmonicFilter.Q.value=1.6;subHarmonicFilter.gain.value=0;
        stageFilter=audioCtx.createBiquadFilter();stageFilter.type='peaking';stageFilter.frequency.value=1200;stageFilter.Q.value=0.8;stageFilter.gain.value=0;
        limiterNode=audioCtx.createDynamicsCompressor();limiterNode.threshold.value=-2.0;limiterNode.knee.value=4.0;limiterNode.ratio.value=16.0;limiterNode.attack.value=0.002;limiterNode.release.value=0.12;
        widenerSplitter=audioCtx.createChannelSplitter(2);widenerMerger=audioCtx.createChannelMerger(2);widenerCrossGain=audioCtx.createGain();widenerCrossGain.gain.value=0;
        const targetOut=(typeof masterGainNode!=='undefined'&&masterGainNode)?masterGainNode:audioCtx.destination;
        const sourceTap=(typeof pannerNode!=='undefined'&&pannerNode)?pannerNode:trebleFilter;
        sourceTap.disconnect();sourceTap.connect(subHarmonicFilter);subHarmonicFilter.connect(stageFilter);stageFilter.connect(widenerSplitter);
        widenerSplitter.connect(widenerMerger,0,0);widenerSplitter.connect(widenerMerger,1,1);
        const invR=audioCtx.createGain();invR.gain.value=-1;const invL=audioCtx.createGain();invL.gain.value=-1;
        widenerSplitter.connect(invR,1);invR.connect(widenerCrossGain);widenerCrossGain.connect(widenerMerger,0,0);
        widenerSplitter.connect(invL,0);invL.connect(widenerCrossGain);widenerCrossGain.connect(widenerMerger,0,1);
        widenerMerger.connect(limiterNode);limiterNode.connect(targetOut);
        proMusicFxBuilt=true;
    }catch(e){}
}

document.getElementById('musicTempoSlider')?.addEventListener('input',e=>{const spd=parseFloat(e.target.value);document.getElementById('valMusicTempo').innerText=spd.toFixed(2)+'x';if(mediaElement){mediaElement.preservesPitch=true;mediaElement.playbackRate=spd;}});
document.getElementById('musicStereoWidth')?.addEventListener('input',e=>{const w=parseInt(e.target.value,10);document.getElementById('valStereoWidth').innerText=w+'%';buildProMusicFxChain();if(widenerCrossGain)widenerCrossGain.gain.value=(w/100)*0.42;});
document.getElementById('musicSubHarmonic')?.addEventListener('input',e=>{const sb=parseInt(e.target.value,10);document.getElementById('valSubHarmonic').innerText=sb+'%';buildProMusicFxChain();if(subHarmonicFilter)subHarmonicFilter.gain.value=(sb/100)*14.0;});

document.querySelectorAll('#soundstageGroup .route-card').forEach(btn=>{
    btn.addEventListener('click',()=>{
        document.querySelectorAll('#soundstageGroup .route-card').forEach(b=>b.classList.remove('active'));btn.classList.add('active');activeSoundstage=btn.dataset.stage;buildProMusicFxChain();
        if(stageFilter){
            if(activeSoundstage==='hall'){stageFilter.frequency.value=950;stageFilter.gain.value=4.5;}
            else if(activeSoundstage==='club'){stageFilter.frequency.value=110;stageFilter.gain.value=6.5;}
            else if(activeSoundstage==='outdoor'){stageFilter.frequency.value=3200;stageFilter.gain.value=5.5;}
            else stageFilter.gain.value=0;
        }
    });
});

document.getElementById('toggleMusicLimiter')?.addEventListener('change',e=>{buildProMusicFxChain();if(limiterNode){limiterNode.ratio.value=e.target.checked?16.0:1.0;limiterNode.threshold.value=e.target.checked?-2.0:0.0;}});

function syncProVocalFx(){
    const gate=parseInt(document.getElementById('micNoiseGate')?.value||25,10)/100;
    const comp=parseInt(document.getElementById('micCompressor')?.value||40,10)/100;
    const warmth=parseInt(document.getElementById('micDeEsserWarmth')?.value||30,10)/100;
    const antiFb=document.getElementById('toggleAntiFeedback')?.checked!==false;
    document.getElementById('valMicGate').innerText=Math.round(gate*100)+'%';
    document.getElementById('valMicComp').innerText=Math.round(comp*100)+'%';
    document.getElementById('valMicWarmth').innerText=Math.round(warmth*100)+'%';
    if(window.AndroidAudio?.setStudioVocalFx)window.AndroidAudio.setStudioVocalFx(gate,comp,warmth,antiFb,activeVocalChar);
}

['micNoiseGate','micCompressor','micDeEsserWarmth'].forEach(id=>document.getElementById(id)?.addEventListener('input',syncProVocalFx));
document.getElementById('toggleAntiFeedback')?.addEventListener('change',syncProVocalFx);

document.querySelectorAll('#vocalCharGroup .route-card').forEach(btn=>{
    btn.addEventListener('click',()=>{document.querySelectorAll('#vocalCharGroup .route-card').forEach(b=>b.classList.remove('active'));btn.classList.add('active');activeVocalChar=btn.dataset.vchar;syncProVocalFx();});
});

window.resetMusicProFx=function(){['musicTempoSlider','musicStereoWidth','musicSubHarmonic'].forEach((id,i)=>{const el=document.getElementById(id);if(el){el.value=i===0?1:0;el.dispatchEvent(new Event('input'));}});document.querySelector('#soundstageGroup [data-stage="normal"]')?.click();};
window.resetMicProFx=function(){const def={micNoiseGate:25,micCompressor:40,micDeEsserWarmth:30};Object.entries(def).forEach(([id,v])=>{const el=document.getElementById(id);if(el){el.value=v;el.dispatchEvent(new Event('input'));}});document.querySelector('#vocalCharGroup [data-vchar="natural"]')?.click();};

mediaElement?.addEventListener('play',()=>setTimeout(buildProMusicFxChain,200));
window.addEventListener('DOMContentLoaded',()=>setTimeout(syncProVocalFx,600));
