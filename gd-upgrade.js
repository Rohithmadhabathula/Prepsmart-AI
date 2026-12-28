/* Isolated GD workflow. Preserves portrait cards and original browser persona voices; local acoustic and vision analysis. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const topics=[
'Should generative AI be allowed in university assessments?','Electric vehicles and charging infrastructure in India','Remote work versus office-based work','Digital payments and financial inclusion','Should coding be taught in every engineering branch?','Public transport versus private vehicles','Social media and student productivity','Is a college degree enough for employability?','Renewable energy versus fossil fuels','Should internships be mandatory for graduation?','Online learning versus classroom learning','Water conservation in Indian cities','Can technology reduce rural healthcare inequality?','The future of cashless societies','Work-life balance in a competitive workplace','Should attendance be mandatory in college?','Privacy versus convenience in smart devices','Space exploration versus spending on Earth','Should single-use plastics be banned?','Are smart cities accessible to everyone?','The role of teamwork in engineering projects','Is automation creating more jobs than it replaces?','Should exams focus more on practical skills?','Electricity from rooftop solar in urban India','The impact of short-form video on attention','How can universities encourage entrepreneurship?','Cybersecurity awareness as a life skill','Should companies prioritize sustainability over short-term profit?','The benefits and risks of autonomous vehicles','How can India reduce electronic waste?','Is freelancing a viable career for graduates?','Should public Wi-Fi be available everywhere?','The importance of communication skills for engineers','Can artificial intelligence improve agriculture?','Should students use digital textbooks instead of paper?','Is competition or cooperation better for innovation?','The role of sports in education','How can cities become more pedestrian friendly?','Should companies adopt a four-day workweek?','How can students manage academic stress?','The future of digital public services','How can engineering education become more inclusive?','Should schools teach personal finance?','Can open-source software improve public services?','Balancing tourism and environmental protection','Should facial recognition be used in public spaces?','The benefits and drawbacks of food delivery apps','How can we make buildings more energy efficient?','Should employers value skills more than qualifications?','Is nuclear energy important for a low-carbon future?','How can communities prepare for natural disasters?','The future of robotics in manufacturing','How can universities reduce food waste?','Should online platforms verify all users?','The role of creativity in technical education','Can virtual reality improve professional training?','How can businesses build consumer trust?','Should AI-generated media carry clear labels?','How can cities manage traffic congestion?','The importance of ethical engineering decisions','Are electric scooters a sustainable commuting option?','Should graduates work at startups or large companies?','How can technology support people with disabilities?','The advantages and disadvantages of cloud computing','How can engineering teams resolve disagreements?','Should repairability be a priority in product design?','The impact of globalization on local businesses','How can students build lifelong learning habits?','Should governments invest more in public libraries?','Can desalination help address water shortages?','How should companies handle customer data?','The role of local languages in digital education'];
const peers=['priya','vikram','ananya'], names={priya:'Priya Iyer',vikram:'Vikram Malhotra',ananya:'Ananya Sen',rahul:'Rahul Varma (Moderator)',user:'You'};
let selected='',s=null,starting=false,gen=0,reportController=null;const memory=new Map();
const norm=t=>t.trim().toLowerCase().replace(/\s+/g,' ');
function historyKey(){return 'prepsmart.gd.topics.v1.'+((AppState.currentUser?.id ? 'server:'+AppState.currentUser.id : AppState.currentUser?.email)||'local');}
function used(){try{const a=JSON.parse(localStorage.getItem(historyKey())||'[]');return [...new Set([...(Array.isArray(a)?a.filter(t=>typeof t==='string'):[]),...(memory.get(historyKey())||[])])];}catch(e){return memory.get(historyKey())||[];}}
function randomTopic(){const seen=used(),remaining=topics.filter(t=>!seen.includes(norm(t)));if(!remaining.length){$('gd-status').textContent='All 72 random topics have been used. Enter your own topic to avoid repeats.';return '';}
const t=remaining[Math.floor(Math.random()*remaining.length)];const next=[...seen,norm(t)];memory.set(historyKey(),next);try{localStorage.setItem(historyKey(),JSON.stringify(next));}catch(e){}return t;}
function displayTopic(t){$('gd-current-topic').textContent=t||'Select a random topic or enter your own.';}
function choose(){if(s||starting)return;$('gd-topic-mode').value='random';$('gd-custom-topic').hidden=true;selected=randomTopic();displayTopic(selected);if(selected)$('gd-status').textContent='Random topic selected. Camera and microphone required.';}
function mode(){if(s||starting)return;const custom=$('gd-topic-mode').value==='custom';$('gd-custom-topic').hidden=!custom;displayTopic(custom?$('gd-custom-topic').value.trim():selected);}
function alive(x){return s===x&&!x.ended;}
function active(x,k){return alive(x)&&x.turn===k;}
function status(t){$('gd-status').textContent=t;}
function caption(t){$('gd-live-transcript').textContent=t;$('gd-caption').textContent=t;}
function captionStatus(t){$('gd-caption-status').textContent=t;}
function message(x,who,text,mode){if(!text.trim())return;const item={speaker:who,text:text.trim().slice(0,4000)};if(who==='user')item.mode=mode;x.history.push(item);const box=document.createElement('div');box.className='gd-msg '+(who==='rahul'?'moderator':who);const title=document.createElement('span');title.className='msg-sender';if(who==='rahul'){const photo=document.createElement('img');photo.src='assets/moderator.jpg';photo.alt='';photo.style.cssText='width:30px;height:30px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:8px';title.append(photo);}title.append(document.createTextNode(names[who]+(mode==='typed'?' (typed)':mode==='practice'?' (built-in practice prompt)':'')+':'));const p=document.createElement('p');p.textContent=item.text;box.append(title,p);$('gd-messages-container').append(box);$('gd-messages-container').scrollTop=$('gd-messages-container').scrollHeight;}
async function request(path,data,signal){const payload={...data,ai_config:window.PrepAIConfig?.get?.()};const ctrl=new AbortController();const cancel=()=>ctrl.abort();if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});const timer=setTimeout(cancel,path==='turn'?18000:35000);try{const r=await fetch('/api/gd/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctrl.signal});const j=await r.json();if(!r.ok)throw Error(j.error||'GD AI unavailable');if(path==='turn'&&(typeof j.text!=='string'||!j.text.trim()))throw Error('No discussion response returned');return j;}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}}
function controls(running){for(const el of [$('gd-topic-mode'),$('gd-custom-topic'),$('btn-start-gd'),$('btn-test-gd-voice'),document.querySelector('#view-gd .subview-actions button')])if(el)el.disabled=running;$('btn-start-gd').style.display=running?'none':'inline-flex';$('btn-stop-gd').style.display=running?'inline-flex':'none';$('btn-raise-hand').disabled=!running;$('gd-user-custom-input').disabled=!running;document.querySelector('#view-gd .gd-user-input-bar button').disabled=!running;}
function stopRecognition(x){
 clearTimeout(x.recRestart);const r=x.rec;x.rec=null;
 if(r){r.onresult=r.onend=r.onerror=r.onstart=r.onaudiostart=null;try{r.abort();}catch(_){}}
}
function stopRec(x){clearTimeout(x.userTimer);clearTimeout(x.silenceTimer);clearTimeout(x.captionWatchdog);stopRecognition(x);}
function resetTurn(x){
 x.cloudRecording?.abort();x.cloudRecording=null;cancelCaptions(x);$('gd-cloud-record').disabled=true;$('gd-retry-mic').disabled=true;
 x.turn++;x.pending?.abort();x.pending=null;clearTimeout(x.speakTimer);stopRec(x);
 if(x.utterance){x.utterance.onend=x.utterance.onerror=null;x.utterance=null;}
 stopAllSpeech();setPeerSpeaking(null,false);return x.turn;
}
function speak(x,who,text,next,practicePrompt=false){
 const k=resetTurn(x);x.phase='peer';$('btn-raise-hand').textContent='Intervene / Speak';
 message(x,who,text,practicePrompt?'practice':undefined);setPeerSpeaking(who,true);
 status(names[who]+' is speaking… You may take the floor.');
 let done=false;const finish=()=>{if(done||!active(x,k))return;done=true;clearTimeout(x.speakTimer);
 if(x.utterance){x.utterance.onend=x.utterance.onerror=null;x.utterance=null;}
 stopAllSpeech();setPeerSpeaking(null,false);next();};
 x.speakTimer=setTimeout(finish,Math.min(40000,Math.max(18000,text.length*180)));
 // The original photos and speaking rings remain visible during every turn, including the moderator.
 try{
  if(!window.speechSynthesis||typeof SpeechSynthesisUtterance!=='function')throw Error('Voice unavailable');
  const u=new SpeechSynthesisUtterance(text),config=PERSONA_VOICE_CONFIGS[who]||PERSONA_VOICE_CONFIGS.aarav;
  x.utterance=u;u.lang='en-IN';u.rate=Math.max(.8,Math.min(1.3,(Number(AppState.voiceSettings.rate)||1)*(config.rate||1)));u.pitch=Math.max(.8,Math.min(1.2,(Number(AppState.voiceSettings.pitch)||1)*(config.pitch||1)));
  const voice=getVoiceForPersona(who);if(voice){u.voice=voice;u.lang=voice.lang;}
  u.onend=finish;u.onerror=()=>{if(active(x,k))status('Browser voice unavailable; read the discussion text.');finish();};
  window.speechSynthesis.resume();window.speechSynthesis.speak(u);
 }catch(e){status('Browser voice unavailable; read the discussion text.');finish();}
}
function fallback(x,peer){
    const pools={
    priya:['What real-world example would support your view on','How could students or communities practically participate in','What evidence would help compare the benefits of','What is the first achievable step toward improving'],
    vikram:['What risks or trade-offs should we consider when discussing','Could the cost or unintended effects change our approach to','What argument might someone with a different perspective make about','What limitation should we acknowledge regarding'],
    ananya:['How might different age groups or communities experience','What fair alternative could address the challenges of','How could we make decisions more inclusive when considering','What long-term outcome would you want to see from']};
    const options=pools[peer].map(q=>q+' this topic?');
    const unused=options.filter(q=>!x.history.some(t=>t.text===q));
    return unused[Math.floor(Math.random()*unused.length)]||'Let us explore a new perspective on '+x.topic+': what practical compromise could the group propose?';
}
async function nextPeer(x){if(!alive(x))return;if(x.peerCount>=2){listen(x);return;}const k=resetTurn(x);x.phase='thinking';$('btn-raise-hand').textContent='Intervene / Speak';const peer=peers[x.peerIndex++%peers.length];status(names[peer]+' is considering the discussion…');const ctrl=new AbortController();x.pending=ctrl;const timeout=setTimeout(()=>ctrl.abort(),20000);let text,practicePrompt=false;try{const j=await request('turn',{topic:x.topic,history:x.history.slice(-100),peer},ctrl.signal);text=j.text;}catch(e){if(!active(x,k))return;x.fallbacks++;practicePrompt=true;text=fallback(x,peer);status('AI model unavailable; using a practice prompt.');}finally{clearTimeout(timeout);}if(!active(x,k))return;x.peerCount++;speak(x,peer,text,()=>nextPeer(x),practicePrompt);}
function currentAnswer(x){return (x.final+' '+x.interim).trim().slice(0,4000);}
function capture(x,typed=''){if(x.phase!=='user'&&!typed)return;const spoken=currentAnswer(x);if(x.phase==='user'){const elapsed=Math.max(0,(x.metrics.audioSeconds-x.metrics.quietSeconds)-(x.turnVoiceStart||0));if(spoken){message(x,'user',spoken,'voice');x.spokenSeconds+=elapsed;}x.final='';x.interim='';caption(spoken||'No speech transcript captured.');captionStatus(spoken?'Your point was added to the discussion.':'No text captured. Use Whisper captions or type.');x.metrics.previousAudioTime=null;x.metrics.quietRun=0;}
if(typed)message(x,'user',typed,'typed');$('gd-user-custom-input').value='';}
async function submit(x,typed=''){
 if(!alive(x)||x.submitting||x.finishing)return;
 x.submitting=true;
 try{if(x.captions)await flushCaptions(x);if(!alive(x)||x.finishing)return;capture(x,typed);resetTurn(x);x.peerCount=0;nextPeer(x);}
 finally{x.submitting=false;}
}
function listen(x){
 if(!alive(x)||x.phase==='user')return;const k=resetTurn(x);x.phase='user';
 $('gd-cloud-record').textContent=x.whisperEnabled?'Whisper captions enabled':'Enable Whisper captions';$('gd-cloud-record').disabled=!window.PrepSpeech||x.whisperEnabled;$('gd-retry-mic').disabled=!!x.whisperEnabled;
 x.userStart=performance.now();x.turnVoiceStart=x.metrics.audioSeconds-x.metrics.quietSeconds;x.final='';x.interim='';x.recFailures=0;x.submitting=false;
 caption('Listening…');captionStatus('Your words will appear here during your turn.');x.metrics.previousAudioTime=null;x.metrics.quietRun=0;
 setPeerSpeaking('user',true);$('btn-raise-hand').textContent='Finish speaking';status('Your turn. Speak now, or type a contribution.');
 x.audioContext?.resume().catch(()=>{});if(x.whisperEnabled)beginCaptions(x,k);else recognize(x,k);
 x.userTimer=setTimeout(()=>{if(active(x,k))submit(x);},35000);
 x.captionWatchdog=setTimeout(()=>{if(active(x,k)&&!currentAnswer(x)&&!x.captions){captionStatus('No text received from the browser. Enable Whisper captions to transcribe microphone audio.');}},6500);
}
function recognize(x,k){
 if(!active(x,k)||x.phase!=='user'||x.rec||x.cloudRecording)return;
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Recognition){status('Live transcription unavailable. Enable Whisper captions or type your point.');captionStatus('Browser transcription unavailable. Enable Whisper captions.');return;}
 let r;try{r=new Recognition();}catch(e){status('Transcription could not initialize. Retry microphone or use Whisper.');return;}
 x.rec=r;r.lang='en-IN';r.continuous=true;r.interimResults=true;
 r.onstart=()=>{if(active(x,k)&&x.rec===r)status('Microphone listening — speak your point.');};
 r.onaudiostart=()=>{if(active(x,k)&&x.rec===r)$('gd-mic-status').textContent='Microphone audio detected.';};
 r.onresult=e=>{if(!active(x,k)||x.rec!==r)return;let interim='';
  for(let i=e.resultIndex;i<e.results.length;i++){const a=e.results[i];if(a.isFinal)x.final=(x.final+' '+a[0].transcript).trim().slice(0,4000);else interim+=' '+a[0].transcript;}
  x.interim=interim.trim().slice(0,4000);if(currentAnswer(x))x.recFailures=0;
  caption(currentAnswer(x)||'Listening…');captionStatus('Browser live transcription');clearTimeout(x.silenceTimer);
  if(currentAnswer(x))x.silenceTimer=setTimeout(()=>{if(active(x,k))submit(x);},4500);
 };
 r.onerror=e=>{if(!active(x,k)||x.rec!==r||e.error==='no-speech'||e.error==='aborted')return;
  if(x.interim)x.final=(x.final+' '+x.interim).trim().slice(0,4000);x.interim='';clearTimeout(x.silenceTimer);stopRecognition(x);
  status('Voice capture paused ('+e.error+'). Retry microphone or enable Whisper captions.');captionStatus('Browser transcription unavailable. Enable Whisper captions or type.');};
 r.onend=()=>{if(!active(x,k)||x.rec!==r)return;
  if(x.interim)x.final=(x.final+' '+x.interim).trim().slice(0,4000);x.interim='';x.rec=null;
  if(++x.recFailures>4){status('No speech result. Retry microphone or use Whisper.');return;}
  x.recRestart=setTimeout(()=>recognize(x,k),350);
 };
 try{const track=x.stream.getAudioTracks().find(t=>t.readyState==='live');try{if(track)r.start(track);else r.start();}catch(e){r.start();}}
 catch(e){stopRecognition(x);status('Transcription could not start. Retry microphone or use Whisper.');}
}
function cancelCaptions(x){
 const c=x.captions;if(!c)return;x.captions=null;c.closed=true;c.controller.abort();try{c.clip?.stop();}catch(_){}
}
function beginCaptions(x,k){
 if(!active(x,k)||x.phase!=='user'||x.captions||!x.whisperEnabled)return;
 if(!window.PrepSpeech?.captionClip){captionStatus('Whisper captions are unavailable in this browser.');return;}
 if(x.interim)x.final=(x.final+' '+x.interim).trim().slice(0,4000);x.interim='';stopRecognition(x);clearTimeout(x.silenceTimer);
 const c={controller:new AbortController(),base:x.final,parts:[],pending:[],closed:false,stopping:false};x.captions=c;
 $('gd-cloud-record').textContent='Whisper captions enabled';$('gd-cloud-record').disabled=true;$('gd-retry-mic').disabled=true;
 captionStatus('Whisper captions: recording short microphone clips…');status('Your turn — speak normally. Text appears after each clip.');
 const valid=()=>active(x,k)&&x.captions===c&&!c.closed;
 const update=()=>{if(!valid())return;x.final=[c.base,...c.parts.filter(Boolean)].filter(Boolean).join(' ').slice(0,4000);caption(currentAnswer(x)||'Listening…');};
 const recordNext=()=>{
  if(!valid()||c.stopping||Date.now()>=x.deadline)return;
  let clip;
  try{clip=window.PrepSpeech.captionClip(x.stream,{duration:6,signal:c.controller.signal});}
  catch(e){captionStatus(e.message+' Use browser recognition or type.');return;}
  c.clip=clip;
  const job=clip.blob.then(async blob=>{
   if(!valid())return;
   c.clip=null;const index=c.parts.length;c.parts.push('');
   // Record the next complete container immediately, independently of network latency.
   if(!c.stopping)recordNext();
   if(!blob.size)return;
   try{const text=await window.PrepSpeech.transcribeClip(blob,c.controller.signal);if(valid()){c.parts[index]=text;update();captionStatus(text?'Whisper captions — text updated.':'No words recognized in the last clip.');}}
   catch(e){if(valid()){captionStatus('Whisper transcription unavailable: '+e.message+' Type missing words.');c.stopping=true;try{c.clip?.stop();}catch(_){};window.setTimeout(async()=>{if(!valid()||x.finishing||x.submitting)return;await flushCaptions(x);if(active(x,k)){x.whisperEnabled=false;$('gd-cloud-record').textContent='Enable Whisper captions';$('gd-cloud-record').disabled=false;$('gd-retry-mic').disabled=false;}},0);}}
  }).catch(e=>{if(valid())captionStatus(e.message+' Type your point.');});
  c.pending.push(job);
 };
 recordNext();
}
async function flushCaptions(x){
 const c=x.captions;if(!c)return;if(c.flush)return c.flush;
 c.stopping=true;try{c.clip?.stop();}catch(_){}
 captionStatus('Finishing your speech transcript…');
 c.flush=Promise.allSettled(c.pending).then(()=>{if(x.captions===c){c.closed=true;x.captions=null;}});
 return c.flush;
}
function formatTime(ms){const sec=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');}
function gazeSample(l){if(!l||l.length<478)return null;const eye=(a,b,top,bottom,iris)=>{const p=l[a],q=l[b],r=l[iris],u=l[top],v=l[bottom];const dx=q.x-p.x,dy=q.y-p.y,den=dx*dx+dy*dy;const height=Math.abs(v.y-u.y);if(den<.00002||height<.005)return null;const horizontal=((r.x-p.x)*dx+(r.y-p.y)*dy)/den;const vertical=(r.y-u.y)/(v.y-u.y);return Math.abs(horizontal-.5)<.21&&vertical>.12&&vertical<.88;};const a=eye(33,133,159,145,468),b=eye(362,263,386,374,473);if(a===null||b===null)return null;const left=l[234],right=l[454],nose=l[1];const ratio=(nose.x-left.x)/(right.x-left.x);return a&&b&&ratio>.30&&ratio<.70;}
    function drawEyes(v, landmarks, gaze) {
        const canvas = $('gd-eye-overlay');
        if (!canvas || !v.videoWidth || !v.videoHeight) return;
        const w = v.clientWidth, h = v.clientHeight;
        if (!w || !h) return;
        if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; }
        const c = canvas.getContext('2d');
        if (!c) return;
        c.clearRect(0,0,w,h);
        if (!landmarks || gaze === null) return;
        const scale=Math.max(w/v.videoWidth,h/v.videoHeight);
        const dx=(w-v.videoWidth*scale)/2, dy=(h-v.videoHeight*scale)/2;
        c.strokeStyle=gaze?'#34d399':'#fbbf24'; c.lineWidth=1.5;
        for(const i of [468,473]){
            const p=landmarks[i];
            if(!p)continue;
            const x=w-(dx+p.x*v.videoWidth*scale), y=dy+p.y*v.videoHeight*scale;
            c.beginPath(); c.arc(x,y,3.5,0,Math.PI*2); c.stroke();
        }
    }

function updateFace(s,now){const v=$('gd-user-video');if(v.readyState<2||v.currentTime===s.lastVideo)return;s.lastVideo=v.currentTime;const result=s.face.detectForVideo(v,now),m=s.metrics;m.faceFrames++;const l=result.faceLandmarks?.[0];if(!l){drawEyes(v,null,null);$('gd-gaze').textContent='Camera gaze: face not visible';return;}m.visible++;const n=l[1];if(n.x>.2&&n.x<.8&&n.y>.15&&n.y<.85)m.centered++;const map=Object.fromEntries((result.faceBlendshapes?.[0]?.categories||[]).map(x=>[x.categoryName,x.score]));for(const [arr,keys] of [[m.smile,['mouthSmileLeft','mouthSmileRight']],[m.brow,['browInnerUp','browOuterUpLeft','browOuterUpRight']],[m.mouth,['jawOpen']]])if(keys.every(k=>Number.isFinite(map[k])))arr.push(keys.reduce((sum,k)=>sum+map[k],0)/keys.length);const g=gazeSample(l);drawEyes(v,l,g);if(g!==null){s.gaze.push(Number(g));$('gd-gaze').textContent=`Camera gaze est.: ${Math.round(100*s.gaze.slice(-20).reduce((a,b)=>a+b,0)/Math.min(20,s.gaze.length))}%`;}else $('gd-gaze').textContent='Camera gaze: tracking uncertain';}
function updatePose(s,now){const v=$('gd-user-video');if(v.readyState<2||v.currentTime===s.lastPose)return;s.lastPose=v.currentTime;const l=s.pose.detectForVideo(v,now).landmarks?.[0];if(!l)return;const [a,b,c,d]=[l[11],l[12],l[23],l[24]];if(![a,b,c,d].every(p=>p&&p.visibility>=.6))return;const shoulderWidth=Math.abs(a.x-b.x);const dy=(c.y+d.y-a.y-b.y)/2;if(shoulderWidth<.06||dy<.08)return;const aspect=v.videoWidth/v.videoHeight||1;s.posture.push({tilt:Math.abs(Math.atan2(a.y-b.y,(a.x-b.x)*aspect)*180/Math.PI)%180,lean:Math.abs(Math.atan2((c.x+d.x-a.x-b.x)*aspect/2,dy)*180/Math.PI)});}
    const visionRoots = ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21', 'https://unpkg.com/@mediapipe/tasks-vision@0.10.21'];
    function visionTimeout(task, label, dispose) {
        let expired=false, timer;
        const pending=Promise.resolve(task).then(value=>{if(expired){dispose?.(value);throw Error(label+' timed out');}return value;});
        return Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error(label+' timed out'));},25000);})]).finally(()=>clearTimeout(timer));
    }
    async function models(s) {
        if (s.modelLoading || !alive(s)) return;
        s.modelLoading = true;
        $('gd-retry-camera').hidden = true;
        $('gd-media').textContent = 'Loading face and posture models…';
        let error;
        try {
            for (const root of visionRoots) {
                if (!alive(s)) return;
                try {
                    const { FaceLandmarker, PoseLandmarker, FilesetResolver } = await visionTimeout(import(root + '/vision_bundle.mjs'),'Vision library');
                    const wasm = await visionTimeout(FilesetResolver.forVisionTasks(root + '/wasm'),'Vision runtime');
                    if (!alive(s)) return;
                    if (!s.face) {
                        const face = await visionTimeout(FaceLandmarker.createFromOptions(wasm, {baseOptions:{modelAssetPath:pptFaceModel,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true}),'Face model',m=>m.close());
                        if (!alive(s)) { face.close(); return; }
                        s.face=face;
                    }
                    $('gd-gaze').textContent = 'Camera gaze: waiting for face';
                    if (!s.pose) {
                        const pose = await visionTimeout(PoseLandmarker.createFromOptions(wasm, {baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1}),'Posture model',m=>m.close());
                        if (!alive(s)) { pose.close(); return; }
                        s.pose=pose;
                    }
                    break;
                } catch(e) { error=e; }
            }
            if (!alive(s)) return;
            if(s.face && s.pose) $('gd-media').textContent='Face and posture tracking active. Frame your shoulders and upper body.';
            else {
                $('gd-media').textContent=(s.face?'Face tracking active; posture model unavailable.':'Camera preview active; face analysis model unavailable.')+' Retry camera analysis.';
                if (!s.face) $('gd-gaze').textContent='Camera gaze: model unavailable';
                $('gd-retry-camera').hidden=false;
                console.warn('GD vision initialization failed:',error?.message||'unknown');
            }
        } finally { s.modelLoading=false; }
    }


function setupAudio(x){
 try{
  if(!x.audioContext||x.audioContext.state==='closed'){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('AudioContext unavailable');x.audioContext=new C();}
  x.audioSource?.disconnect();x.audioSource=x.audioContext.createMediaStreamSource(x.stream);x.analyser=x.audioContext.createAnalyser();x.analyser.fftSize=2048;x.audioBuffer=new Float32Array(2048);x.audioSource.connect(x.analyser);x.audioContext.resume().catch(()=>{});
 }catch(e){x.analyser=null;$('gd-mic-status').textContent='Microphone meter unavailable. Retry microphone.';}
}
function media(x){
 setupAudio(x);models(x);x.measureTimer=setInterval(()=>{
 if(!alive(x))return;
 if(!x.stream.getTracks().every(t=>t.readyState==='live'&&t.enabled)){finish(x,'Camera or microphone disconnected');return;}
 if(document.hidden)return;const now=performance.now();
 if(x.phase==='user'&&x.analyser){
  try{
   if(x.audioContext.state==='running'){
    pptReadAudio(x,now);let sum=0;for(const a of x.audioBuffer)sum+=a*a;
    $('gd-mic-fill').style.width=Math.min(100,Math.round(Math.sqrt(sum/x.audioBuffer.length)*520))+'%';
    $('gd-mic-status').textContent=x.stream.getAudioTracks().some(t=>t.muted)?'Microphone muted by device.':'Microphone active — speak to see the level meter.';
   }else $('gd-mic-status').textContent='Microphone analyzer suspended. Retry microphone.';
  }catch(e){x.analyser=null;$('gd-mic-status').textContent='Microphone analysis failed. Retry microphone.';}
 }else $('gd-mic-fill').style.width='0%';
 if(x.face&&now-(x.faceTick||0)>300){x.faceTick=now;try{updateFace(x,now);}catch(e){x.face.close();x.face=null;drawEyes($('gd-user-video'),null,null);$('gd-gaze').textContent='Camera gaze: unavailable';$('gd-media').textContent='Face tracking unavailable; retry camera analysis.';$('gd-retry-camera').hidden=false;}}
 if(x.pose&&now-(x.poseTick||0)>550){x.poseTick=now;try{updatePose(x,now);}catch(e){x.pose.close();x.pose=null;$('gd-media').textContent='Posture tracking unavailable; retry camera analysis.';$('gd-retry-camera').hidden=false;}}
 },100);
}
async function start(){if(window.PrepStudy?.blocked('gd'))return;if(s||starting)return;const custom=$('gd-topic-mode').value==='custom';if(!custom&&!selected){selected=randomTopic();displayTopic(selected);}const topic=custom?$('gd-custom-topic').value.trim():selected;if(!topic||topic.length>300){status('Enter a topic or select a random topic.');return;}if(!navigator.mediaDevices?.getUserMedia){status('Use Chrome or Edge on localhost/HTTPS with camera and microphone access.');return;}starting=true;try{unlockBrowserAudio();}catch(_){}const token=++gen;reportController?.abort();$('btn-start-gd').disabled=true;let stream,ctx;try{const C=window.AudioContext||window.webkitAudioContext;if(C){ctx=new C();ctx.resume().catch(()=>{});}status('Allow both camera and microphone…');stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480}},audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:false}});if(token!==gen)return;if(!stream.getAudioTracks().some(t=>t.readyState==='live')||!stream.getVideoTracks().some(t=>t.readyState==='live'))throw Error('Camera and microphone are mandatory.');ctx?.resume().catch(()=>{});const x={progressOwner:window.PrepProgress?.owner(),topic,stream,audioContext:ctx,metrics:pptFreshMetrics(),gaze:[],posture:[],history:[],turn:0,peerCount:0,peerIndex:0,spokenSeconds:0,fallbacks:0,final:'',interim:'',phase:'starting',start:Date.now(),deadline:Date.now()+300000};s=x;stream=null;ctx=null;AppState.isGDActive=true;selected='';displayTopic(topic);$('gd-report').hidden=true;$('gd-messages-container').replaceChildren();$('gd-user-custom-input').value='';$('gd-user-video').srcObject=x.stream;$('gd-user-video').play().catch(()=>{});$('gd-user-video').style.display='block';$('gd-cam-placeholder').style.display='none';$('gd-media').textContent='Loading local camera analysis…';$('gd-gaze').textContent='Camera gaze: loading';$('gd-mic-status').textContent='Microphone connected; waiting for your turn.';x.whisperEnabled=$('gd-whisper-preference').checked;$('gd-whisper-preference').disabled=true;caption('Speak during your turn to see your words here.');captionStatus('');controls(true);$('gd-timer-display').textContent='05:00';x.clock=setInterval(()=>{if(!alive(x))return;const ms=x.deadline-Date.now();$('gd-timer-display').textContent=formatTime(ms);if(ms<=0)finish(x,'Five-minute round complete');},250);x.endTimer=setTimeout(()=>finish(x,'Five-minute round complete'),300000);media(x);speak(x,'rahul','Welcome to the five-minute group discussion. Our topic is '+topic+'. Listen to one another and support your points with reasons.',()=>nextPeer(x));}catch(e){if(token===gen)status('GD not started: '+e.message);}finally{if(stream)stream.getTracks().forEach(t=>t.stop());if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});if(token===gen){starting=false;$('btn-start-gd').disabled=false;}}}
function localReport(x,reason){
 function deliveryReport(x){
  const lines=[];
  if(typeof pptSummarize==='function'&&typeof pptDeliveryFeedback==='function')lines.push(pptDeliveryFeedback(pptSummarize(x.metrics)));
  if(x.gaze?.length>=10)lines.push('Estimated camera gaze: '+Math.round(100*x.gaze.reduce((a,b)=>a+b,0)/x.gaze.length)+'% of valid samples (not calibrated eye contact).');else lines.push('Camera gaze: insufficient valid samples.');
  if(x.posture?.length>=10&&typeof pptPercentile==='function')lines.push('Shoulder tilt estimate: '+Math.round(pptPercentile(x.posture.map(p=>Math.min(p.tilt,180-p.tilt)),.5))+'°; torso lean estimate: '+Math.round(pptPercentile(x.posture.map(p=>p.lean),.5))+'° (camera-relative).');else lines.push('Posture: insufficient valid samples.');
  return lines.join('\n');
 }const entries=x.history.filter(t=>t.speaker==='user');const voice=entries.filter(t=>t.mode==='voice');const transcript=voice.map(t=>t.text).join(' ');const words=transcript.match(/\b[\w]+\b/g)||[];const fillers=(transcript.match(/\b(?:um+|uh+|erm+|hmm+|you know|I mean)\b/gi)||[]).length;return reason+'\nTopic: '+x.topic+'\nContributions: '+entries.length+'\nSpeaking pace: '+(words.length&&x.spokenSeconds>=3?Math.round(words.length*60/x.spokenSeconds)+' words/min':'Not measured')+'\nFiller words detected: '+(words.length?fillers:'Not measured')+'\n\nDelivery analysis:\n'+deliveryReport(x)+'\n\nWhat you said:\n'+(entries.map((t,i)=>(i+1)+'. '+t.text).join('\n')||'No contributions captured.')+'\n\nPractice: explain one clear idea, give an example and respond to a peer. '+(x.fallbacks?'Some peer turns used built-in practice prompts.':'');}
function cleanup(x){x.ended=true;resetTurn(x);clearInterval(x.clock);clearInterval(x.measureTimer);clearTimeout(x.endTimer);try{x.face?.close();}catch(e){}try{x.pose?.close();}catch(e){}try{x.audioSource?.disconnect();}catch(e){}if(x.audioContext&&x.audioContext.state!=='closed')x.audioContext.close().catch(()=>{});x.stream.getTracks().forEach(t=>t.stop());drawEyes($('gd-user-video'),null,null);$('gd-user-video').srcObject=null;$('gd-user-video').style.display='none';$('gd-cam-placeholder').style.display='flex';$('gd-gaze').textContent='Camera standby';$('gd-media').textContent='';$('gd-mic-status').textContent='';$('gd-mic-fill').style.width='0%';$('gd-retry-camera').hidden=true;$('btn-raise-hand').textContent='Intervene / Speak';s=null;AppState.isGDActive=false;$('gd-whisper-preference').disabled=false;$('gd-whisper-preference').checked=false;cloudButton.textContent='Enable Whisper captions';controls(false);}
async function finish(x,reason,show=true){if(!alive(x))return;if(x.finishing){if(!show){cancelCaptions(x);cleanup(x);}return;}x.finishing=true;const draft=show?$('gd-user-custom-input').value.trim().slice(0,4000):'';if(show&&x.captions)await flushCaptions(x);else if(!show&&x.captions)cancelCaptions(x);if(!alive(x))return;if(x.phase==='user'||draft)capture(x,draft);try{cleanup(x);}catch(e){x.ended=true;for(const track of x.stream?.getTracks()||[]){try{track.stop()}catch(_){}}s=null;AppState.isGDActive=false;controls(false);}status(reason);if(!show)return;const token=++gen;$('gd-report').hidden=false;$('gd-local-report').textContent=localReport(x,reason);$('gd-ai-report').textContent='Preparing AI content review…';$('gd-report').scrollIntoView({behavior:'smooth'});let progressId;try{progressId=window.PrepProgress?.add(x.progressOwner,'gd',{detail:x.topic,seconds:(Date.now()-x.start)/1000,count:x.history.filter(t=>t.speaker==='user').length,metrics:window.PrepProgress.sessionMetrics(x,x.history.filter(t=>t.speaker==='user'&&t.mode==='voice').map(t=>t.text),x.spokenSeconds)});}catch(e){}if(!x.history.some(t=>t.speaker==='user')){$('gd-ai-report').textContent='Content assessment unavailable: no candidate contributions.';return;}const ctrl=new AbortController();reportController=ctrl;try{const j=await request('report',{topic:x.topic,history:x.history.slice(-100),review_version:1},ctrl.signal);if(!Number.isFinite(j.score)||j.score<0||j.score>100||typeof j.feedback!=='string'||!j.feedback.trim())throw Error('AI returned an incomplete report.');try{if(j.assessment_available!==false)window.PrepProgress?.score(x.progressOwner,progressId,j.score);}catch(e){}if(token===gen)$('gd-ai-report').textContent=`${j.assessment_available===false?'Discussion content: not assessed':'Discussion content: '+j.score+'/100 (AI coaching estimate)'}\n\n${j.feedback}\n\n${window.PrepAnswerReview?.format(j.reviews)||'Per-answer review unavailable.'}`;}catch(e){if(token===gen)$('gd-ai-report').textContent='AI review unavailable: '+(e.message||'Request failed')+'. Your captured contributions are shown above.';}}
const cloudButton=document.createElement('button');cloudButton.id='gd-cloud-record';cloudButton.type='button';cloudButton.className='btn btn-secondary';cloudButton.textContent='Enable Whisper captions';cloudButton.disabled=true;$('btn-raise-hand').after(cloudButton);
cloudButton.onclick=()=>{
 const x=s;if(!x||!alive(x)||x.phase!=='user'||x.captions||!window.PrepSpeech)return;
 if(!window.confirm('Enable free Whisper captions for this GD session? Short microphone clips are sent to Groq for speech-to-text during your speaking turns only.'))return;
 x.whisperEnabled=true;beginCaptions(x,x.turn);
};
const wrap=$('gd-user-video').parentElement;
const overlay=document.createElement('canvas');overlay.id='gd-eye-overlay';overlay.setAttribute('aria-hidden','true');overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;';wrap.append(overlay);
const candidate=$('peer-user');
const captionBox=document.createElement('div');captionBox.style.cssText='margin:10px 0;padding:9px;border:1px solid #43556b;border-radius:9px;text-align:left;overflow-wrap:anywhere;';
const captionLabel=document.createElement('strong');captionLabel.textContent='Your live speech transcript';captionLabel.style.cssText='display:block;font-size:13px;';
const captionText=document.createElement('p');captionText.id='gd-caption';captionText.setAttribute('aria-live','polite');captionText.style.cssText='font-size:14px;white-space:pre-wrap;margin:8px 0;max-height:160px;overflow-y:auto;';captionText.textContent='Speak during your turn to see your words here.';
const captionNote=document.createElement('small');captionNote.id='gd-caption-status';captionNote.setAttribute('role','status');captionNote.style.cssText='display:block;font-size:12px;';captionBox.append(captionLabel,captionText,captionNote);candidate.append(captionBox);
const preference=document.createElement('label');preference.style.cssText='display:block;text-align:left;font-size:12px;margin:8px 0;';
const check=document.createElement('input');check.type='checkbox';check.id='gd-whisper-preference';preference.append(check,document.createTextNode(' Use free Whisper captions during my turns (short mic clips sent to Groq)'));candidate.append(preference);
const gaze=document.createElement('small');gaze.id='gd-gaze';gaze.textContent='Camera standby';gaze.style.cssText='display:block;margin-top:8px;';candidate.append(gaze);
const mediaNote=document.createElement('small');mediaNote.id='gd-media';mediaNote.style.cssText='display:block;padding:8px;';candidate.append(mediaNote);
const micNote=document.createElement('small');micNote.id='gd-mic-status';micNote.setAttribute('role','status');micNote.style.cssText='display:block;padding:4px;';candidate.append(micNote);
const meter=document.createElement('div');meter.style.cssText='height:4px;border-radius:8px;background:#334155;overflow:hidden;width:80%;margin:4px auto;';const fill=document.createElement('div');fill.id='gd-mic-fill';fill.style.cssText='height:100%;width:0%;background:#22d3ee;';meter.append(fill);candidate.append(meter);
const retryMic=document.createElement('button');retryMic.id='gd-retry-mic';retryMic.type='button';retryMic.className='btn btn-secondary btn-sm';retryMic.textContent='Retry microphone';retryMic.disabled=true;cloudButton.after(retryMic);retryMic.onclick=()=>{
 const x=s;if(!x||!alive(x)||x.phase!=='user'||x.captions||x.cloudRecording)return;
 if(x.interim)x.final=(x.final+' '+x.interim).trim().slice(0,4000);x.interim='';stopRecognition(x);clearTimeout(x.silenceTimer);clearTimeout(x.userTimer);x.recFailures=0;
 if(!x.analyser)setupAudio(x);x.audioContext?.resume().catch(()=>{});recognize(x,x.turn);
 const k=x.turn;x.userTimer=setTimeout(()=>{if(active(x,k))submit(x);},35000);
};
const retryCamera=document.createElement('button');retryCamera.id='gd-retry-camera';retryCamera.type='button';retryCamera.className='btn btn-secondary btn-sm';retryCamera.textContent='Retry camera analysis';retryCamera.hidden=true;candidate.append(retryCamera);retryCamera.onclick=()=>{if(s&&alive(s))models(s);};
$('gd-topic-mode').onchange=mode;$('gd-custom-topic').oninput=mode;generateNewGDTopic=choose;startGDSimulation=start;stopGDSimulation=()=>{if(s)finish(s,'Discussion ended by user');};interveneInGD=()=>{if(!s)return;if(s.phase==='user'){submit(s);}else listen(s);};submitGDArgument=()=>{if(!s)return;const t=$('gd-user-custom-input').value.trim().slice(0,4000);if(t)submit(s,t);};$('gd-user-custom-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&s){e.preventDefault();submitGDArgument();}});controls(false);
let owner=historyKey();const oldNav=navigateTo;navigateTo=function(id){if(id==='gd'&&owner!==historyKey()){owner=historyKey();selected='';mode();}if(id!=='gd'){gen++;reportController?.abort();if(starting){starting=false;$('btn-start-gd').disabled=false;}if(s)finish(s,'Discussion closed',false);}return oldNav(id);};window.addEventListener('pagehide',()=>{gen++;reportController?.abort();if(s)finish(s,'Discussion closed',false);});
})();
