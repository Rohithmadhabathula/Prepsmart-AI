/* PrepSmart browser-local talking avatar. No API key, SDK, GPU server, or video uploads.
   Original canvas illustration; mouth animation follows speech boundaries when available.
   This is approximate animation, not photorealistic or audio-derived phoneme tracking. */
(() => {
    'use strict';
    let current = null;
    const styles = {
        aarav:['#294d78','#b98259','#20252d',false], priya:['#8055a1','#c18d65','#27222d',true],
        vikram:['#2d6b66','#ab7953','#25252a',false], ananya:['#a04969','#cf996f','#33252b',true],
        rahul:['#475569','#b58966','#65656e',false], kavita:['#337c85','#be855e','#30232b',true]
    };
    const speechAvailable = () => !!(window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function');
    function hasVideoProvider() { return speechAvailable(); }
    function getEngineLabel() { return 'Browser animated avatar · approximate lip-sync'; }
    function refreshConfig() { return Promise.resolve({mode:'browser',freeOnly:true}); }
    function clearConfig() { cancel(); }
    function cleanup(job, stopSpeech = false) {
        if (job.closed) return;
        job.closed = true;
        clearTimeout(job.timer);
        cancelAnimationFrame(job.raf);
        if (job.utterance) job.utterance.onstart = job.utterance.onboundary = job.utterance.onend = job.utterance.onerror = null;
        if (current === job) {
            current = null;
            if (stopSpeech) try { window.speechSynthesis.cancel(); } catch (_) {}
        }
        job.canvas.remove();
        if (job.portrait) job.portrait.style.visibility = job.oldVisibility;
        job.stage.style.position = job.oldPosition;
    }
    function cancel() { if (current) cleanup(current, true); }
    function ellipse(ctx,x,y,rx,ry,color) {
        ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
    }
    function draw(job, now) {
        const ctx=job.ctx, [jacket,skin,hair,longHair]=styles[job.persona]||styles.aarav;
        const W=job.canvas.width,H=job.canvas.height;
        const elapsed=Math.max(0,now-job.startedAt);
        const boost=now-job.boundaryAt < 150 ? .32 : 0;
        const active=job.started && !window.speechSynthesis.paused;
        const mouth=active ? Math.max(2,2+8*Math.abs(Math.sin(elapsed/68)*Math.cos(elapsed/157))+boost*8) : 2;
        const blink=now%4300>4170 ? 1.1 : 4.2;
        ctx.clearRect(0,0,W,H);
        const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#0d2235');bg.addColorStop(1,'#1c3d55');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
        ctx.save();ctx.translate(W/2,H*.49+Math.sin(now/900)*1.8);
        ellipse(ctx,0,110,102,72,jacket);
        ellipse(ctx,0,67,26,29,skin);
        if(longHair)ellipse(ctx,0,0,57,77,hair);
        ellipse(ctx,-45,5,9,14,skin);ellipse(ctx,45,5,9,14,skin);
        ellipse(ctx,0,-4,47,62,skin);
        ctx.fillStyle=hair;ctx.beginPath();ctx.ellipse(0,-43,50,29,0,Math.PI,2*Math.PI);ctx.lineTo(50,-36);ctx.quadraticCurveTo(15,-68,-42,-23);ctx.lineTo(-50,-36);ctx.closePath();ctx.fill();
        ellipse(ctx,-18,-7,5.5,blink,'#202938');ellipse(ctx,18,-7,5.5,blink,'#202938');
        ctx.strokeStyle='#734b3b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-4,16);ctx.lineTo(3,17);ctx.stroke();
        ellipse(ctx,0,34,15,mouth,'#683b3a');
        if(mouth>5)ellipse(ctx,0,31,11,2.3,'#fff2df');
        ctx.restore();
    }
    function play({text, persona='aarav', host, valid=()=>true, onDone=()=>{}, onFallback=()=>{}, status=()=>{}}) {
        const clean=String(text||'').replace(/[*#_`~\[\]]/g,'').trim();
        if (!host || !clean || !speechAvailable() || !valid()) return false;
        cancel();
        const stage=host.querySelector('.iv-avatar-stage')||host;
        const portrait=stage.querySelector('canvas.iv-avatar-canvas, img.iv-avatar-img, :scope > img');
        const canvas=document.createElement('canvas');canvas.width=360;canvas.height=260;
        const ctx=canvas.getContext('2d'); if(!ctx)return false;
        canvas.className='ps-avatar-stream ps-local-avatar';
        canvas.setAttribute('role','img');
        canvas.setAttribute('aria-label','Illustrated AI avatar with approximate talking animation');
        canvas.style.cssText='display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:3;border-radius:inherit;pointer-events:none;';
        const oldPosition=stage.style.position;
        if(window.getComputedStyle(stage).position==='static')stage.style.position='relative';
        const oldVisibility=portrait?.style.visibility||'';
        if(portrait)portrait.style.visibility='hidden';
        stage.prepend(canvas);
        const utterance=new window.SpeechSynthesisUtterance(clean);
        const job={stage,portrait,oldVisibility,oldPosition,canvas,ctx,persona,utterance,closed:false,started:false,startedAt:performance.now(),boundaryAt:-Infinity,raf:0,timer:0};
        current=job;
        const alive=()=>current===job&&!job.closed&&valid();
        const finish=(ok,message)=>{
            if(job.closed)return;
            const notify=alive();cleanup(job,!ok);
            if(notify){status(message);if(ok)onDone();else onFallback();}
        };
        const tick=now=>{if(!alive()){cleanup(job,true);return;}draw(job,now);job.raf=requestAnimationFrame(tick);};
        utterance.lang='en-IN';
        const config=(typeof AppState!=='undefined'&&AppState.voiceSettings)||{};
        utterance.rate=Math.max(.8,Math.min(1.3,Number(config.rate)||1));
        utterance.pitch=Math.max(.8,Math.min(1.2,(Number(config.pitch)||1)*(styles[persona]?.[3]?1.08:.94)));
        try {
            // Prefer device-provided voices rather than a cloud speech vendor.
            const available=window.speechSynthesis.getVoices().filter(v=>v.localService!==false);
            const preferred=typeof getVoiceForPersona==='function'?getVoiceForPersona(persona):null;
            const voice=available.includes(preferred)?preferred:available.find(v=>v.lang==='en-IN')||available.find(v=>/^en/i.test(v.lang))||available[0];
            if(voice){utterance.voice=voice;utterance.lang=voice.lang;}
        } catch (_) {}
        utterance.onstart=()=>{if(alive()){job.started=true;job.startedAt=performance.now();status('Browser avatar speaking · approximate lip-sync');}};
        utterance.onboundary=()=>{if(alive())job.boundaryAt=performance.now();};
        utterance.onend=()=>finish(true,'Avatar finished speaking');
        utterance.onerror=()=>finish(false,'Browser voice unavailable — read the displayed text');
        job.timer=setTimeout(()=>finish(false,'Browser voice timed out — read the displayed text'),Math.min(120000,Math.max(10000,clean.length*140+4000)));
        job.raf=requestAnimationFrame(tick);
        status('Preparing browser voice…');
        try {window.speechSynthesis.resume();window.speechSynthesis.speak(utterance);} catch (_){finish(false,'Browser voice unavailable — read the displayed text');}
        return true;
    }
    window.PrepAvatar={play,cancel,hasVideoProvider,getEngineLabel,refreshConfig,clearConfig};
    window.addEventListener('pagehide',cancel);
    // Interview and GD invoke play() directly; reuse it for JAM coaching.
    // Keep PPT narration on its existing browser voice path to preserve slide layout.
    if(typeof speakText==='function'&&typeof stopAllSpeech==='function'&&typeof navigateTo==='function'){
        const oldSpeak=speakText,oldStop=stopAllSpeech,oldNav=navigateTo;
        stopAllSpeech=function(){cancel();return oldStop.apply(this,arguments);};
        navigateTo=function(id){if(typeof AppState!=='undefined'&&id!==AppState.currentView)cancel();return oldNav.apply(this,arguments);};
        speakText=function(text,callback=null,personaOverride=null){
            const view=AppState.currentView;
            const host=view==='jam'&&AppState.isJAMActive?document.querySelector('#view-jam .jam-coach-photo-wrap'):null;
            if(!host||!hasVideoProvider()){cancel();return oldSpeak.apply(this,arguments);}
            oldStop();cancel();
            if(!play({text,persona:personaOverride||'kavita',host,valid:()=>AppState.currentView===view&&AppState.isJAMActive,onDone:()=>callback?.(),onFallback:()=>callback?.()}))return oldSpeak.apply(this,arguments);
        };
    }
})();
