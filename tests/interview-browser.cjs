/* Full browser regression for the interview completion bug; fake capture, no paid calls. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 const base=process.env.PS_TEST_URL||'http://127.0.0.1:8765';
 try {
  const page=await browser.newPage({viewport:{width:1440,height:900},permissions:['camera','microphone']});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let reportFailure=false, question=0, submitted=[];
  await page.route('**/*',route=>{
   const u=route.request().url();
   if(u===base+'/api/auth/status')return route.fulfill({json:{mode:'demo'}});
   if(u.startsWith(base+'/api/interview/next'))return route.fulfill({json:{question:'Practice question '+(++question),fallback:false}});
   if(u.startsWith(base+'/api/interview/report')){submitted=route.request().postDataJSON().history; return route.fulfill(reportFailure?{status:503,json:{error:'Simulated offline provider'}}:{json:{score:84,feedback:'Use more examples.'}});}
   if(u.startsWith(base+'/api/'))return route.fulfill({status:503,json:{error:'Offline browser fixture'}});
   return u.startsWith(base)?route.continue():route.abort();
  });
  await page.addInitScript(()=>{window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;});
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('.ps-header-actions [data-ps-auth=register]').click();
  await page.locator('#reg-name').fill('Interview Test');
  await page.locator('#reg-email').fill('interview-browser-test@example.com');
  await page.locator('#reg-age').fill('20');await page.locator('#reg-education').selectOption('undergraduate');
   await page.locator('#reg-password').fill('TestOnlyPassword123');
  await page.locator('#form-register button[type=submit]').click();
  await page.locator('#view-dashboard').waitFor({state:'visible'});
  await page.evaluate(()=>{window.PrepAvatar.play=opts=>{setTimeout(()=>opts.onDone(),10);return true;};navigateTo('interview');});
  const start=async()=>{
   await page.locator('#iv-branch').selectOption('CSE');
   await page.locator('#iv-type').selectOption('technical');
   await page.locator('#iv-qcount').selectOption('3');
   await page.locator('#iv-start').click();
   await page.waitForFunction(()=>!document.querySelector('#iv-submit').disabled);
  };
  await start();
  for(let i=0;i<3;i++){
   await page.waitForFunction(()=>!document.querySelector('#iv-submit').disabled);
   await page.locator('#iv-typed').fill('Candidate response '+(i+1));
   await page.locator('#iv-submit').click();
  }
  await page.locator('#iv-results').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#iv-ai').textContent.includes('84/100'));
  assert.match(await page.locator('#iv-local').innerText(),/Candidate response 3/);
  assert.equal(submitted.length,3);
  assert.equal(await page.locator('#iv-arena').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.querySelector('#iv-video').srcObject),null);
  await page.locator('#iv-restart').click();
  await page.locator('#iv-setup').waitFor({state:'visible'});
  reportFailure=true;await start();
  await page.locator('#iv-typed').fill('Answer before ending early');
  await page.locator('#iv-end').click();
  await page.locator('#iv-results').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#iv-ai').textContent.includes('unavailable'));
  assert.match(await page.locator('#iv-local').innerText(),/Answer before ending early/);
  assert.deepEqual(errors,[]);
  console.log('PASS: browser interview normal completion, visible report, three answers, restart, early end, offline provider, released camera');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
