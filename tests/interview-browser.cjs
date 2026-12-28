/* Full browser regression for the interview completion bug; fake capture, no paid calls. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 const base=process.env.PS_TEST_URL||'http://127.0.0.1:8765';
 try {
  const page=await browser.newPage({viewport:{width:1440,height:900},permissions:['camera','microphone']});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let reportFailure=false, question=0, submitted=[], fallbackLoaded=0;
  const visionFixture=`
    export const FilesetResolver={forVisionTasks:async()=>({})};
    const landmarks=()=>{const a=Array.from({length:478},()=>({x:.5,y:.5,visibility:1}));
      const p=(i,x,y)=>a[i]={x,y,visibility:1};
      p(33,.30,.40);p(133,.42,.40);p(159,.36,.38);p(145,.36,.42);p(468,.36,.40);
      p(362,.58,.40);p(263,.70,.40);p(386,.64,.38);p(374,.64,.42);p(473,.64,.40);
      p(234,.25,.50);p(454,.75,.50);p(1,.50,.50);return a;};
    export const FaceLandmarker={createFromOptions:async()=>({detectForVideo:()=>({faceLandmarks:[landmarks()],faceBlendshapes:[{categories:[]}]}),close(){}})};
    export const PoseLandmarker={createFromOptions:async()=>({detectForVideo:()=>({landmarks:[Array.from({length:33},(_,i)=>({x:i===11||i===23?.3:.7,y:i===11||i===12?.4:.8,visibility:1}))]}),close(){}})};
  `;
  await page.route('**/*',route=>{
   const u=route.request().url();
   if(u.includes('cdn.jsdelivr.net/npm/@mediapipe/tasks-vision')&&u.endsWith('/vision_bundle.mjs'))return route.abort();
   if(u.includes('unpkg.com/@mediapipe/tasks-vision')&&u.endsWith('/vision_bundle.mjs')){fallbackLoaded++;return route.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:visionFixture});}
   if(u===base+'/api/auth/status')return route.fulfill({json:{mode:'demo'}});
   if(u.startsWith(base+'/api/interview/next'))return route.fulfill({json:{question:'Practice question '+(++question),fallback:false}});
   if(u.startsWith(base+'/api/interview/report')){const d=route.request().postDataJSON();assert.equal(d.review_version,1);submitted=d.history; return route.fulfill(reportFailure?{status:503,json:{error:'Simulated offline provider'}}:{json:{score:84,feedback:'Use more examples.',reviews:submitted.map((t,i)=>({index:i+1,question:t.question,answer:t.answer,verdict:t.answer?'partially_correct':'not_answered',explanation:'Fixture rationale.',improved_answer:'A more specific example.',next_step:'Practise another example.'}))}});}
   if(u.startsWith(base+'/api/'))return route.fulfill({status:503,json:{error:'Offline browser fixture'}});
   return u.startsWith(base)?route.continue():route.abort();
  });
  await page.addInitScript(()=>{
   window.spoken=[];window.recognizers=[];window.speechStarts=0;
   const voices=[{name:'Ravi',lang:'en-IN',localService:true},{name:'Heera',lang:'en-IN',localService:true}];
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>voices,speaking:false,pending:false,resume(){},cancel(){},speak(u){window.spoken.push(u);window.speechStarts++;}}});
   Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{constructor(text){this.text=text}}});
   window.SpeechRecognition=class{constructor(){window.recognizers.push(this)} start(track){this.track=track;this.onstart?.();this.onaudiostart?.();}abort(){}};
   window.webkitSpeechRecognition=window.SpeechRecognition;
  });
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('.ps-header-actions [data-ps-auth=register]').click();
  await page.locator('#reg-name').fill('Interview Test');
  await page.locator('#reg-email').fill('interview-browser-test@example.com');
  await page.locator('#reg-age').fill('20');await page.locator('#reg-education').selectOption('undergraduate');
   await page.locator('#reg-password').fill('TestOnlyPassword123');
  await page.locator('#form-register button[type=submit]').click();
  await page.locator('#view-dashboard').waitFor({state:'visible'});
  await page.evaluate(()=>{window.PrepAvatar.play=()=>{throw Error('Cartoon avatar must never be used in interview')};window.PrepVoiceTTS=()=>{throw Error('Paid voice must never be used in interview')};navigateTo('interview');});
  const finishSpeech=async(expected)=>{
   await page.waitForFunction(n=>window.speechStarts>=n,expected);
   assert.equal(await page.locator('#iv-panel .ps-local-avatar').count(),0);
   assert.equal(await page.locator('#iv-panel .iv-avatar-img').count(),3);
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('#iv-panel .iv-avatar-img')).every(i=>i.complete&&i.naturalWidth>0&&getComputedStyle(i).visibility==='visible'));
   assert.equal(await page.evaluate(()=>window.spoken.at(-1).voice.lang),'en-IN');
   await page.evaluate(()=>window.spoken.at(-1).onend());
   await page.waitForFunction(()=>!document.querySelector('#iv-submit').disabled);
  };
  const start=async(expected)=>{
   await page.locator('#iv-branch').selectOption('CSE');
   await page.locator('#iv-type').selectOption('technical');
   await page.locator('#iv-qcount').selectOption('3');
   await page.locator('#iv-start').click();
   await finishSpeech(expected);
  };
  await start(1);
  await page.waitForFunction(()=>document.querySelector('#iv-media').textContent.includes('Face and posture tracking active'));
  await page.waitForFunction(()=>document.querySelector('#iv-gaze').textContent.includes('100%'));
  assert(fallbackLoaded>0);
  assert(await page.locator('#iv-eye-overlay').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===3&&n>0)));
  assert(await page.evaluate(()=>recognizers.at(-1).track.kind==='audio'));
  await page.evaluate(()=>recognizers.at(-1).onerror({error:'network'}));
  await page.locator('#iv-retry-mic').click();
  await page.evaluate(()=>{const a=[{transcript:'Spoken microphone answer'}];a.isFinal=true;recognizers.at(-1).onresult({resultIndex:0,results:[a]});});
  assert.match(await page.locator('#iv-typed').inputValue(),/Spoken microphone answer/);
  for(let i=0;i<3;i++){
   if(i>0)await finishSpeech(i+1);
   if(i===1)assert.equal(await page.evaluate(()=>window.spoken.at(-1).voice.name),'Heera');
   if(i>0)await page.locator('#iv-typed').fill('Candidate response '+(i+1));
   await page.locator('#iv-submit').click();
  }
  await page.locator('#iv-results').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#iv-ai').textContent.includes('84/100'));
  assert.match(await page.locator('#iv-ai').innerText(),/Answer-by-answer content review[\s\S]*Partially correct[\s\S]*A more specific example/);
  assert.match(await page.locator('#iv-local').innerText(),/Candidate response 3/);
  assert.equal(submitted.length,3);assert.equal(submitted[0].answer,'Spoken microphone answer');
  assert.equal(await page.locator('#iv-arena').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.querySelector('#iv-video').srcObject),null);
  await page.locator('#iv-restart').click();
  await page.locator('#iv-setup').waitFor({state:'visible'});
  reportFailure=true;await start(4);
  await page.locator('#iv-typed').fill('Answer before ending early');
  await page.locator('#iv-end').click();
  await page.locator('#iv-results').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#iv-ai').textContent.includes('unavailable'));
  assert.match(await page.locator('#iv-local').innerText(),/Answer before ending early/);
  assert.deepEqual(errors,[]);
  console.log('PASS: original photos and persona speech, mic transcription/retry, CDN fallback, synthetic gaze overlay, interview completion, early end, provider failure and camera cleanup');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
