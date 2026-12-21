const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
 try{
 const page=await browser.newPage();
 await page.setContent('<div id="host" style="width:360px;height:260px"><img style="visibility:visible"></div>');
 await page.evaluate(()=>{
  Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{paused:false,getVoices:()=>[],resume(){},cancel(){window.cancelled=true},speak(u){window.utterance=u;u.onstart()}}});
  Object.defineProperty(window,"SpeechSynthesisUtterance",{configurable:true,value:class{constructor(text){this.text=text}}});
  window.done=0;window.fallback=0;
 });
 await page.addScriptTag({path:path.join(__dirname,'../avatar-stream.js')});
 const result=await page.evaluate(()=>{
  const host=document.querySelector('#host'),a=PrepAvatar;
  const run=()=>a.play({host,text:'Practice your interview',onDone:()=>done++,onFallback:()=>fallback++});
  run();return {canvas:!!host.querySelector('canvas'),hidden:host.querySelector('img').style.visibility,engine:a.getEngineLabel()};
 });
 assert(result.canvas);assert.equal(result.hidden,'hidden');assert.match(result.engine,/approximate/);
 await page.waitForTimeout(100);
 assert(await page.locator('canvas').evaluate(c=>c.getContext('2d').getImageData(2,2,1,1).data[3]>0));
 await page.evaluate(()=>utterance.onend());
 assert.equal(await page.locator('canvas').count(),0);
 assert.equal(await page.evaluate(()=>done),1);
 await page.evaluate(()=>{PrepAvatar.play({host:document.querySelector('#host'),text:'Retry',onFallback:()=>fallback++});utterance.onerror();});
 assert.equal(await page.evaluate(()=>fallback),1);
 await page.evaluate(()=>{PrepAvatar.play({host:document.querySelector('#host'),text:'Cancel'});PrepAvatar.clearConfig()});
 assert.equal(await page.locator('canvas').count(),0);
 assert.equal(await page.locator('img').evaluate(i=>i.style.visibility),'visible');
 assert(await page.evaluate(()=>cancelled));
 console.log('PASS: browser avatar canvas renders, speech lifecycle, error fallback, cancellation, portrait restored (synthetic speech events)');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
