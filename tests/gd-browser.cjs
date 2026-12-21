/* GD regression: portraits, original persona voice, microphone retry, vision fallback, report and cleanup. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 const base=process.env.PS_TEST_URL||'http://127.0.0.1:8765';
 try {
  const page=await browser.newPage({viewport:{width:1440,height:900},permissions:['camera','microphone']});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let invalid=false,submitted=[],fallbackLoaded=0,turns=0,uploads=0;
  const visionFixture=`
   export const FilesetResolver={forVisionTasks:async()=>({})};
   const landmarks=()=>{const a=Array.from({length:478},()=>({x:.5,y:.5,visibility:1}));const p=(i,x,y)=>a[i]={x,y,visibility:1};
    p(33,.30,.40);p(133,.42,.40);p(159,.36,.38);p(145,.36,.42);p(468,.36,.40);
    p(362,.58,.40);p(263,.70,.40);p(386,.64,.38);p(374,.64,.42);p(473,.64,.40);
    p(234,.25,.50);p(454,.75,.50);p(1,.50,.50);return a;};
   export const FaceLandmarker={createFromOptions:async()=>({detectForVideo:()=>({faceLandmarks:[landmarks()],faceBlendshapes:[{categories:[]}]}),close(){}})};
   export const PoseLandmarker={createFromOptions:async()=>({detectForVideo:()=>({landmarks:[Array.from({length:33},(_,i)=>({x:(i===11||i===23)?.3:.7,y:(i===11||i===12)?.4:.8,visibility:1}))]}),close(){}})};
  `;
  await page.route('**/*',route=>{
   const u=route.request().url();
   if(u.includes('cdn.jsdelivr.net/npm/@mediapipe/tasks-vision')&&u.endsWith('/vision_bundle.mjs'))return route.abort();
   if(u.includes('unpkg.com/@mediapipe/tasks-vision')&&u.endsWith('/vision_bundle.mjs')){fallbackLoaded++;return route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:visionFixture});}
   if(u===base+'/api/auth/status')return route.fulfill({json:{mode:'demo'}});
   if(u===base+'/api/gd/turn')return route.fulfill({json:{text:'A distinct discussion point '+(++turns)}});
   if(u===base+'/api/speech/transcribe'){const raw=route.request().postDataBuffer();assert(raw&&raw.length>150&&raw.includes(Buffer.from('filename="caption.')));assert.match(route.request().headers()['content-type'],/multipart\/form-data/);uploads++;return route.fulfill({json:{text:'Whisper captured my point '+uploads}});}
   if(u===base+'/api/gd/report'){submitted=route.request().postDataJSON().history;return route.fulfill({json:invalid?{}:{score:81,feedback:'Give more examples.'}});}
   if(u.startsWith(base+'/api/'))return route.fulfill({status:503,json:{error:'Offline fixture'}});
   return u.startsWith(base)?route.continue():route.abort();
  });
  await page.addInitScript(()=>{
   window.spoken=[];window.recognizers=[];
   const voices=[{name:'Ravi',lang:'en-IN',localService:true},{name:'Heera',lang:'en-IN',localService:true}];
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>voices,speaking:false,pending:false,resume(){},cancel(){},speak(u){window.spoken.push(u);}}});
   Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text}}});
   window.SpeechRecognition=class{constructor(){window.recognizers.push(this)}start(track){this.track=track;this.onstart?.();this.onaudiostart?.();}abort(){}};
   window.webkitSpeechRecognition=window.SpeechRecognition;
  });
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('.ps-header-actions [data-ps-auth=register]').click();
  await page.locator('#reg-name').fill('Discussion Test');await page.locator('#reg-email').fill('gd-browser-test@example.com');await page.locator('#reg-age').fill('20');await page.locator('#reg-education').selectOption('undergraduate');await page.locator('#reg-password').fill('TestOnlyPassword123');await page.locator('#form-register button[type=submit]').click();
  await page.locator('#view-dashboard').waitFor({state:'visible'});
  await page.evaluate(()=>{window.PrepAvatar.play=()=>{throw Error('GD must not use cartoon avatar')};window.PrepVoiceTTS=()=>{throw Error('GD must not use paid voice')};navigateTo('gd');});
  const verifyPortraits=async()=>{
   assert.equal(await page.locator('#view-gd .ps-local-avatar').count(),0);
   assert.equal(await page.locator('#view-gd .gd-peer-card').count(),4);
   await page.waitForFunction(()=>[...document.querySelectorAll('#view-gd img.gd-peer-photo')].length===3&&[...document.querySelectorAll('#view-gd img.gd-peer-photo')].every(i=>i.complete&&i.naturalWidth>0&&getComputedStyle(i).visibility==='visible'));
   assert(await page.locator('#gd-user-video').isVisible());
  };
  await page.locator('#btn-start-gd').click();
  await page.waitForFunction(()=>spoken.length>=1);
  assert.match(await page.locator('#gd-timer-display').innerText(),/^0[45]:[0-5][0-9]$/);
  await verifyPortraits();
  assert.equal(await page.evaluate(()=>spoken[0].voice.name),'Ravi');
  assert.equal(await page.locator('#gd-messages-container img[src="assets/moderator.jpg"]').count(),1);
  await page.evaluate(()=>spoken[0].onend());
  await page.waitForFunction(()=>spoken.length>=2);
  await verifyPortraits();assert.equal(await page.evaluate(()=>spoken[1].voice.name),'Heera');
  await page.waitForFunction(()=>document.querySelector('#gd-media').textContent.includes('Face and posture tracking active'));
  await page.waitForFunction(()=>document.querySelector('#gd-gaze').textContent.includes('100%'));
  assert(fallbackLoaded>0);
  assert(await page.locator('#gd-eye-overlay').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===3&&n>0)));
  await page.locator('#btn-raise-hand').click();
  await page.waitForFunction(()=>recognizers.length>0);
  assert.equal(await page.evaluate(()=>recognizers.at(-1).track.kind),'audio');
  await page.evaluate(()=>recognizers.at(-1).onerror({error:'network'}));
  await page.locator('#gd-retry-mic').click();
  await page.evaluate(()=>{const a=[{transcript:'My spoken discussion point has evidence'}];a.isFinal=true;recognizers.at(-1).onresult({resultIndex:0,results:[a]});});
  assert.match(await page.locator('#gd-live-transcript').innerText(),/My spoken discussion point/);assert.match(await page.locator('#gd-caption').innerText(),/My spoken discussion point/);
  await page.locator('#btn-stop-gd').click();
  await page.locator('#gd-report').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#gd-ai-report').textContent.includes('81/100'));
  assert(submitted.some(t=>t.speaker==='user'&&t.mode==='voice'&&t.text.includes('My spoken discussion point')));
  assert.match(await page.locator('#gd-local-report').innerText(),/Delivery analysis:[\s\S]*camera gaze[\s\S]*(posture|shoulder tilt)/i);
  assert.equal(await page.evaluate(()=>document.querySelector('#gd-user-video').srcObject),null);
  invalid=true;
  const firstTopic=await page.locator('#gd-current-topic').innerText();
  await page.locator('#btn-start-gd').click();await page.waitForFunction(()=>spoken.length>=3);
  assert.notEqual(await page.locator('#gd-current-topic').innerText(),firstTopic);
  await page.locator('#gd-user-custom-input').fill('My second typed contribution');
  await page.locator('#gd-user-custom-input').press('Enter');
  await page.locator('#btn-stop-gd').click();
  await page.waitForFunction(()=>document.querySelector('#gd-ai-report').textContent.includes('incomplete report'));
  assert.match(await page.locator('#gd-local-report').innerText(),/My second typed contribution/);
  // Explicit, session-scoped consent enables actual MediaRecorder clips. No external calls.
  assert.equal(uploads,0);
  invalid=false;await page.locator('#gd-whisper-preference').check();
  const prior=await page.evaluate(()=>spoken.length);
  await page.locator('#btn-start-gd').click();await page.waitForFunction(n=>spoken.length>n,prior);
  await page.locator('#btn-raise-hand').click();
  await page.waitForFunction(()=>document.querySelector('#gd-caption').textContent.includes('Whisper captured my point 1'),null,{timeout:20000});
  assert.match(await page.locator('#gd-live-transcript').innerText(),/Whisper captured my point 1/);
  await page.locator('#btn-stop-gd').click();
  await page.waitForFunction(()=>document.querySelector('#gd-ai-report').textContent.includes('81/100'));
  assert(submitted.some(t=>t.speaker==='user'&&t.mode==='voice'&&t.text.includes('Whisper captured my point 1')));
  assert.equal(await page.locator('#gd-whisper-preference').isChecked(),false);
  assert.equal(await page.evaluate(()=>document.querySelector('#gd-user-video').srcObject),null);
  // JAM uses the same capture path, with its own 60-second lifecycle.
  await page.evaluate(()=>navigateTo('jam'));
  const jamSpeech=await page.evaluate(()=>spoken.length),jamRecCount=await page.evaluate(()=>recognizers.length);
  await page.locator('#btn-start-jam').click();
  await page.waitForFunction(n=>spoken.length>n,jamSpeech);
  assert.equal(await page.locator('#view-jam .ps-local-avatar').count(),0);
  await page.evaluate(()=>spoken.at(-1).onend());
  await page.waitForFunction(n=>recognizers.length>n,jamRecCount);
  assert(await page.evaluate(()=>recognizers.at(-1).track.kind==='audio'));
  await page.evaluate(()=>recognizers.at(-1).onerror({error:'network'}));
  await page.locator('#jam-retry-mic').click();
  await page.evaluate(()=>{const a=[{transcript:'My JAM speech contains an example'}];a.isFinal=true;recognizers.at(-1).onresult({resultIndex:0,results:[a]});});
  assert.match(await page.locator('#jam-transcript-box').innerText(),/My JAM speech contains an example/);
  assert.equal(await page.locator('#jam-word-count').innerText(),'6');
  await page.evaluate(()=>finishJAMChallenge());
  await page.locator('#jam-evaluation-box').waitFor({state:'visible'});
  assert.notEqual(await page.locator('#jam-res-score').innerText(),'No speech');
  assert.equal(await page.evaluate(()=>document.querySelector('#jam-user-video').srcObject),null);
  const jamUploads=uploads;await page.locator('#jam-whisper-preference').check();
  const beforeJam=await page.evaluate(()=>spoken.length);
  await page.locator('#btn-start-jam').click();await page.waitForFunction(n=>spoken.length>n,beforeJam);
  await page.evaluate(()=>spoken.at(-1).onend());
  await page.waitForFunction(()=>document.querySelector('#jam-transcript-box').textContent.includes('Whisper captured my point'),null,{timeout:20000});
  assert(uploads>jamUploads);
  await page.evaluate(()=>finishJAMChallenge());
  await page.locator('#jam-evaluation-box').waitFor({state:'visible'});
  assert.notEqual(await page.locator('#jam-res-score').innerText(),'No speech');
  assert.equal(await page.locator('#jam-whisper-preference').isChecked(),false);
  assert.equal(await page.evaluate(()=>document.querySelector('#jam-user-video').srcObject),null);
  console.log('PASS: JAM live browser captions and retry, continuous consented Whisper upload, word counts, final transcript and media cleanup');
  assert.deepEqual(errors,[]);
  console.log('PASS: GD original portraits, moderator layout, persona voice, microphone recovery, visible browser captions, continuous consented Whisper audio upload, vision fallback, report validation, unique topics and camera cleanup');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
