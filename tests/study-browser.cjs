/* Real local accounts on a temporary server, synthetic presentation, external traffic blocked. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events');
(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'practice-')),file=path.join(temp,'water.pptx');
 const server=spawn(process.env.PYTHON||'python',[path.join(__dirname,'study_server.py'),file],{stdio:['ignore','pipe','inherit']});
 let browser;
 try{
    const base=(await Promise.race([once(server.stdout,'data').then(([chunk])=>String(chunk).trim()),once(server,'exit').then(()=>{throw Error('Server stopped');})]));
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base));
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
    const errors=[];
    let provider=true,prepareCount=0;
    async function create(width){
        const page=await browser.newPage({viewport:{width,height:900}});
        page.on('pageerror',e=>errors.push(e.message));
        page.setDefaultTimeout(16000);
        await page.addInitScript(()=>{window.calls=0;window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;navigator.mediaDevices.getUserMedia=async()=>{window.calls++;throw Error('No devices');};});
        await page.route('**/*',route=>{
            const url=route.request().url();
            if(!url.startsWith(base+'/'))return route.abort();
            if(url.endsWith('/api/ppt/prepare')){
                prepareCount++;
                const body=route.request().postDataJSON();
                assert.equal(body.title,'Water use');assert.equal(body.notes,'Explain the water meter.');
                assert.equal(body.next_title,'Applications');
                return route.fulfill(provider?{json:{script:'We saved fifty litres.',question:'How much?',answer:'50 litres.',tip:'Emphasise the amount.',transition:'Next, applications.'}}:{status:503,json:{error:'Test offline'}});
            }
            if(url.includes('/api/')&&!/\/api\/(auth|admin)\//.test(url))return route.fulfill({status:503,json:{error:'Offline'}});
            return route.continue();
        });
        await page.goto(base);
        await page.waitForFunction(()=>window.PrepServerAuth?.mode()==='server');
        return page;
    }
    async function login(p,name){
        await p.click('.ps-header-actions [data-ps-auth=login]');
        await p.fill('#login-email',name+'@example.test');await p.fill('#login-password','Test-account-1234');
        await p.click('#form-login button[type=submit]');await p.waitForSelector('#view-dashboard');
    }
    async function register(p,name,age,education){
        await p.click('.ps-header-actions [data-ps-auth=register]');
        await p.fill('#reg-name',name);await p.fill('#reg-email',name+'@example.test');
        await p.fill('#reg-age',String(age));await p.selectOption('#reg-education',education);
        await p.fill('#reg-password','Test-account-1234');await p.click('#form-register button[type=submit]');
        await p.waitForSelector('#view-dashboard');
    }
    const p=await create(390);
    await register(p,'Student',17,'undergraduate');
    assert(await p.isVisible('#ps-study-intro'));
    await p.click('#study-doom');await p.waitForSelector('#doom-panel');
    await p.click('.doom-close');
    for(const id of ['interview','gd','jam','resume','jobs']){
        await p.click('.nav-btn[data-view="'+id+'"]');await p.waitForSelector('#ps-study-dialog');
        assert(!(await p.isVisible('#view-'+id)));await p.click('#study-close');
    }
    await p.locator('.feature-card').nth(1).press('Enter');await p.click('#study-ppt');await p.waitForSelector('#view-ppt');
    // Study accounts may use PPT mock practice, but cloud audio remains locked.
    assert.equal(await p.isVisible('#ppt-mock-start'),true);
    // Merely navigating to PPT must not request media; starting is an explicit user action.
    assert.equal(await p.evaluate(()=>window.calls),0);
    await p.fill('#ppt-topic-input','Preserve draft');
    await p.click('#deck-upload');await p.setInputFiles('#deck-file',file);
    await p.waitForSelector('#deck-guide');
    assert.equal(await p.textContent('#slide-title'),'Water use');
    assert.match(await p.textContent('#slide-speaker-notes'),/water meter/);
    assert.match(await p.textContent('#deck-summary'),/Slides 3.*Missing text 1/);
    assert.equal(prepareCount,0);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await p.click('#deck-ai');await p.waitForFunction(()=>document.querySelector('#deck-question').textContent==='How much?');
    assert.match(await p.textContent('#slide-speaker-notes'),/fifty litres/);
    provider=false;await p.click('#deck-ai');await p.waitForFunction(()=>document.querySelector('#deck-ai-status').textContent.includes('Test offline') && document.querySelector('#deck-ai-status').textContent.includes('local slide guide'));
    assert.match(await p.textContent('#slide-speaker-notes'),/fifty litres/);
    await p.selectOption('#deck-index','1');assert.match(await p.textContent('#slide-content'),/A & B/);
    await p.selectOption('#deck-index','2');await p.fill('#deck-description','Water diagram');await p.click('#deck-add');
    assert.match(await p.textContent('#slide-content'),/Water diagram/);
    await p.setInputFiles('#deck-file',{name:'bad.pptx',mimeType:'application/octet-stream',buffer:Buffer.from('bad')});
    await p.waitForFunction(()=>document.querySelector('#deck-status').textContent.includes('previous deck'));
    await p.click('#deck-create');assert.equal(await p.inputValue('#ppt-topic-input'),'Preserve draft');
    await p.click('#deck-upload');assert.equal(await p.inputValue('#deck-index'),'2');
    await p.click('#ppt-mock-start');await p.locator('#ppt-cloud-record').waitFor({state:'attached'});
    assert(await p.isVisible('#ppt-transcript'));
    assert.equal(await p.isVisible('#ppt-cloud-record'),false);
    assert.equal((await p.request.post(base+'/api/speech/transcribe')).status(),403);
    await p.evaluate(()=>pptMockCancel());
    await p.click('#deck-remove');assert(!(await p.isVisible('#deck-guide')));
    await p.click('#user-pill');await p.click('#ps-feedback-button');await p.fill('#ps-feedback-text','Please add science topics');
    await p.click('#ps-feedback-form button[type=submit]');await p.waitForSelector('#ps-feedback-dialog',{state:'hidden'});
    await p.reload();await p.waitForSelector('#ps-study-intro');
    console.log('PASS student access, locked keyboard and navigation routes, no camera without explicit practice, student cloud speech blocked, ordered PPTX, notes, AI, offline, blank and corrupt slides, restore, feedback');
    const a=await create(1440);await login(a,'admin');await a.waitForSelector('#ps-admin-dialog');
    await a.waitForSelector('#ps-admin-users tr');await a.fill('#ps-admin-search','Student');
    assert.equal(await a.locator('#ps-admin-users tr').count(),1);
    for(const width of [320,390,768,1440]){
        await a.setViewportSize({width,height:800});
        assert(await a.evaluate(()=>['#ps-admin-dialog','.ps-admin-table'].every(selector=>{
            const box=document.querySelector(selector);
            return box.scrollWidth<=box.clientWidth+1;
        })), 'Admin account controls overflow at '+width);
    }
    await a.click('[data-admin-page=feedback]');await a.getByText('Please add science topics').waitFor();
    await a.getByText('Mark resolved',{exact:true}).click();await a.getByText('Reopen',{exact:true}).waitFor();
    await a.click('[data-admin-page=modules]');
    const jobs=a.locator('#ps-module-list article').filter({hasText:'Job Matcher'});
    a.once('dialog',d=>d.accept());await jobs.getByText('Pause',{exact:true}).click();
    await jobs.getByText('Resume',{exact:true}).waitFor();
    await a.click('[data-admin-page=accounts]');a.once('dialog',d=>d.accept());
    await a.getByText('Reset study details',{exact:true}).click();
    await a.getByText('Details needed',{exact:true}).filter({visible:true}).first().waitFor();
    await a.click('[data-admin-page=history]');await a.locator('#ps-admin-log').getByText(/Reset study details/).waitFor();
    assert.equal((await p.request.get(base+'/api/auth/session')).status(),401);
    console.log('PASS admin search, feedback review, module pause, reset studies, activity log and sign-out');
    const l=await create(768);await login(l,'legacy');await l.waitForSelector('#ps-study-form');
    await l.fill('#existing-age','18');await l.selectOption('#existing-education','school');await l.click('#ps-study-form button[type=submit]');
    await l.waitForSelector('#ps-study-dialog',{state:'hidden'});assert(await l.isVisible('#ps-study-intro'));
    const adult=await create(1440);await register(adult,'Adult',18,'higher_secondary');
    await adult.click('[data-view=interview]');await adult.waitForSelector('#view-interview');
    await adult.click('[data-view=jobs]');assert(!(await adult.isVisible('#view-jobs')));
    await adult.click('[data-view=ppt]');await adult.click('#deck-upload');await adult.setInputFiles('#deck-file',file);await adult.waitForSelector('#deck-guide');
    assert(await adult.isVisible('#ppt-mock-start'));
    await adult.click('#ppt-mock-start');
    await adult.locator('#ppt-cloud-record').waitFor({state:'attached'});
    assert(await adult.isVisible('#ppt-transcript'));
    for(let i=0;i<3;i++){
        await adult.fill('#ppt-transcript','Sample answer for slide '+i);
        await adult.evaluate(()=>pptMockNext());
    }
    await adult.waitForFunction(()=>document.querySelector('#ppt-results').textContent.includes('Sample answer for slide 2'));
    await adult.evaluate(()=>handleLogout());assert.equal(await adult.textContent('#slide-title'),'');
    assert.deepEqual(errors,[]);
    console.log('PASS existing account, Class 10 adult, adult at threshold, paused module, uploaded deck mock completion, upload cleanup');
 } finally{await browser?.close();server.kill();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
