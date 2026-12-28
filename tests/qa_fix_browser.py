"""Browser regressions for the 2026-12-28 QA findings. All external APIs are fixtures.
Run: python tests/qa_fix_browser.py (requires Playwright and Chromium, CHROME_PATH optional).
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import Popen, PIPE
from playwright.sync_api import sync_playwright
import os
import sys

ROOT=Path(__file__).resolve().parents[1]
CHROME=os.environ.get('CHROME_PATH','/usr/bin/chromium')
EVIDENCE=Path(os.environ.get('QA_EVIDENCE','/tmp/prepsmart-qa-evidence'))
EVIDENCE.mkdir(parents=True,exist_ok=True)
SEEN=[]

def nav(p,v):
    p.evaluate('(v)=>navigateTo(v)',v)
    p.locator('#view-'+v).wait_for(state='visible')
def reg(p,name,email):
    p.click('.ps-header-actions [data-ps-auth=register]')
    p.fill('#reg-name',name);p.fill('#reg-email',email);p.fill('#reg-age','22')
    p.select_option('#reg-education','undergraduate');p.fill('#reg-password','Test-account-1234')
    p.click('#form-register button[type=submit]');p.locator('#view-dashboard').wait_for(state='visible')
def screenshot(p,name):
    p.screenshot(path=str(EVIDENCE/(name+'.png')),animations='disabled')
def report_item(index,question,answer,verdict='incorrect'):
    return dict(index=index,question=question,answer=answer,verdict=verdict,explanation='Example review grounded in the provided answer.',improved_answer='Solar energy is renewable; coal is a fossil fuel.',next_step='Verify factual claims.')
def main(base):
    errors=[];requests=[]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=CHROME,args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
        def create():
            p=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True,permissions=['camera','microphone'])
            p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)))
            def route(r):
                u=r.request.url
                if not u.startswith(base):return r.abort()
                if u.endswith('/api/jobs/live'):
                    return r.fulfill(json={'jobs':[{'id':'fixture','title':'Cloud Engineer','company':'QA Example','location':'India','portal':'Remotive','type':'job','skills':['Python'],'missing':['Kubernetes','Go'],'url':'https://example.test/job','matchScore':33,'description':'Python Kubernetes Go cloud deployment','summary':'Python Kubernetes Go'}],'sources':['Remotive'],'portalLinks':{},'syncedAt':'2026-12-28T00:00:00Z'})
                if u.endswith('/api/ppt/generate'):return r.fulfill(status=503,json={'error':'Fixture provider unavailable'})
                if u.endswith('/api/doom/chat'):return r.fulfill(status=503,json={'error':'Fixture provider unavailable'})
                if u.endswith('/api/gd/turn'):return r.fulfill(json={'text':'Consider the impact of energy sources.'})
                if u.endswith('/api/gd/report'):
                    d=r.request.post_data_json;requests.append(('gd',d))
                    reviews=[report_item(i,d['topic'],t['text']) for i,t in enumerate((t for t in d['history'] if t['speaker']=='user'),1)]
                    return r.fulfill(json={'score':50,'feedback':'Fixture aggregate review','reviews':reviews})
                if u.endswith('/api/jam/report'):
                    d=r.request.post_data_json;requests.append(('jam',d))
                    return r.fulfill(json={'score':75,'feedback':'Fixture','reviews':[report_item(1,d['topic'],d['answer'],'opinion_based')]})
                return r.continue_()
            p.route('**/*',route)
            p.add_init_script("""window.recos=[];Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{name:'Ravi',lang:'en-IN',localService:true}],speaking:false,pending:false,resume(){},cancel(){},speak(u){setTimeout(()=>u.onend?.(),200)}}});window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};window.SpeechRecognition=class{constructor(){recos.push(this)}start(){this.onstart?.();this.onaudiostart?.()}abort(){}};window.webkitSpeechRecognition=window.SpeechRecognition;""")
            p.goto(base,wait_until='domcontentloaded');return p
        def check(name,fn):
            try:
                fn();SEEN.append((name,'PASS'));print('PASS',name,flush=True)
            except Exception as e:
                SEEN.append((name,'FAIL'));import traceback;print('FAIL',name,str(e),flush=True);traceback.print_exc()
                try:screenshot(p,'failure-'+name.split()[0])
                except Exception:pass
        p=create();reg(p,'QA Candidate','qa-candidate@example.test')
        def keys():
            nav(p,'interview');assert not p.locator('[data-client-ai-settings]').is_visible()
            cfg=p.evaluate("""()=>{localStorage.setItem('prepsmart.ppt.ai.config.v1',JSON.stringify({provider:'groq',model:'QA-MARKER',api_key:'DUMMY'}));PrepAIConfig.set({provider:'groq',api_key:'DUMMY'});openAPIKeysModal();return PrepAIConfig.get()}""")
            assert cfg['api_key']=='' and cfg['provider']=='auto'
            assert not p.locator('#api-keys-modal').is_visible()
            screenshot(p,'PS01-provider-managed')
        check('PS01 credential isolation',keys)
        def resume():
            nav(p,'resume');p.fill('#rm-name','QA Candidate');p.fill('#rm-education','BTech CSE, 2027');p.fill('#rm-skills','SQL, Python');p.click('#rm-generate')
            assert p.locator('#rm-contact-error').is_visible();assert 'contact method' in p.locator('#rm-contact-error').inner_text()
            screenshot(p,'PS10-inline-contact')
            p.fill('#rm-email','qa-candidate@example.test');p.click('#rm-generate');p.locator('#rm-review').wait_for(state='visible')
        check('PS10 conditional contact validation',resume)
        def jobs():
            nav(p,'jobs');p.get_by_text('Cloud Engineer',exact=True).wait_for();p.get_by_role('button',name='Prepare Cover Letter').click()
            assert p.locator('#af-education').input_value()=='BTech CSE, 2027'
            for field in ('phone','linkedin','github','exp'):assert not p.locator('#af-'+field).input_value(),field
            letter=p.locator('#af-coverletter').input_value()
            assert '99%' not in letter and '34%' not in letter and 'Kubernetes' not in letter and 'Python' in letter
            screenshot(p,'PS02-03-factual-letter')
            p.evaluate("""()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('denied'))}});window.open=()=>null;}""")
            p.click('#af-submit');p.wait_for_function("document.querySelector('#af-status').textContent.includes('Could not copy')")
            assert p.locator('#autofill-modal').is_visible();assert p.locator('#af-status a').count()==1
            screenshot(p,'PS12-copy-denied')
            p.evaluate("""()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.resolve()}})}""")
            p.click('#af-submit');p.wait_for_function("document.querySelector('#af-status').textContent.includes('Cover letter copied')")
            p.evaluate('closeAutoFillModal()')
        check('PS02 PS03 PS12 cover-letter and clipboard',jobs)
        def tailor():
            original=p.locator('#rm-paper').text_content()
            p.get_by_role('button',name='Analyze & Tailor Resume').click();p.locator('#rm-tailoring').wait_for(state='visible')
            p.click('#rm-tailor-analyze');assert 'confirm' in p.locator('#rm-tailor-status').inner_text().lower()
            p.check('#rm-tailor-confirm');p.click('#rm-tailor-analyze')
            assert 'Kubernetes' in p.locator('#rm-tailor-results').inner_text()
            assert not p.locator('#rm-tailor-preview').is_visible();assert p.locator('#rm-paper').text_content()==original
            p.locator('#rm-tailor-results input').first.check();p.click('#rm-tailor-approve');p.locator('#rm-tailor-preview').wait_for(state='visible')
            new=p.locator('#rm-tailor-paper').inner_text();assert 'Python, SQL' in new;assert 'Kubernetes' not in new
            assert p.locator('#rm-paper').text_content()==original
            screenshot(p,'FR01-consented-tailoring')
            with p.expect_download(timeout=20000) as dl:p.click('#rm-tailor-pdf')
            downloaded=dl.value;assert downloaded.suggested_filename.endswith('_Tailored_Resume.pdf');downloaded.save_as(EVIDENCE/'QA_Tailored_Resume.pdf')
        check('FR01 consent and separate PDF',tailor)
        def ppt():
            nav(p,'ppt');p.fill('#ppt-topic-input','Python Data Structures');p.fill('#ppt-count-select','3');p.select_option('#ppt-visual-mode','none');p.click('#btn-generate-ppt')
            p.get_by_role('button',name='Build Outline from My Notes Instead').click()
            p.wait_for_function("AppState.currentDeck?.title==='Python Data Structures'")
            progress=p.evaluate("""()=>JSON.parse(localStorage.getItem('prepsmart.progress.v1.'+PrepProgress.owner())||'[]')""")
            assert str(progress).count('Python Data Structures')==1,progress
            nav(p,'dashboard');screenshot(p,'PS06-outline-progress')
        check('PS06 fallback deck recorded',ppt)
        def doom():
            p.click('#doom-launch');p.check('#doom-remember')
            p.fill('#doom-input','Which API provider and key should I configure?');p.locator('#doom-input').press('Enter')
            p.wait_for_function("document.querySelector('#doom-messages').textContent.includes('Groq or OpenRouter')")
            p.fill('#doom-input','Help me with a Python and SQL career roadmap');p.locator('#doom-input').press('Enter')
            p.wait_for_function("document.querySelector('#doom-messages').textContent.includes('Choose a target role')")
            p.fill('#doom-input','Can you explain the first step in detail?');p.locator('#doom-input').press('Enter')
            p.wait_for_function("document.querySelector('#doom-messages').textContent.includes('GROUP BY')")
            screenshot(p,'PS07-11-doom-context')
            p.reload(wait_until='domcontentloaded');p.locator('#view-dashboard').wait_for(state='visible');p.click('#doom-launch')
            assert 'GROUP BY' in p.locator('#doom-messages').inner_text();p.click('.doom-close')
        check('PS07 PS11 Doom provider context and refresh',doom)
        def gd():
            nav(p,'gd');p.select_option('#gd-topic-mode','custom');p.fill('#gd-custom-topic','Renewable energy and fossil fuels');p.click('#btn-start-gd');p.locator('#btn-stop-gd').wait_for(state='visible')
            p.fill('#gd-user-custom-input','Coal is a renewable source of energy.');p.click('#btn-stop-gd')
            p.wait_for_function("document.querySelector('#gd-ai-report').textContent.includes('Incorrect')")
            d=[d for m,d in requests if m=='gd'][-1]
            assert d['review_version']==1 and sum(t['speaker']=='user' and t['text']=='Coal is a renewable source of energy.' for t in d['history'])==1
            assert 'Coal is a renewable source of energy.' in p.locator('#gd-local-report').inner_text()
            screenshot(p,'PS04-FR02-gd-review')
        check('PS04 FR02 GD unsubmitted draft and verdict',gd)
        def jam():
            nav(p,'jam');p.click('#btn-start-jam');p.wait_for_function('AppState.isJAMActive && recos.length>0')
            p.evaluate("""()=>{const a=[{transcript:'I like Python and I like SQL'}];a.isFinal=true;recos.at(-1).onresult({resultIndex:0,results:[a]});}""")
            assert p.locator('#jam-filler-count').inner_text()=='0'
            p.evaluate('finishJAMChallenge()');p.wait_for_function("document.querySelector('#jam-content-review').textContent.includes('Opinion-based')")
            assert '0 Fillers' in p.locator('#jam-res-pauses').inner_text()
            assert [d for m,d in requests if m=='jam'][-1]['answer']=='I like Python and I like SQL'
            screenshot(p,'PS05-FR02-jam-review')
        check('PS05 FR02 JAM filler and final review',jam)
        def account():
            p.evaluate('handleLogout()');p.locator('#ps-landing').wait_for(state='visible')
            reg(p,'Second QA Candidate','qa-second@example.test')
            assert p.evaluate("PrepAIConfig.get().api_key==='' && !localStorage.getItem('prepsmart.ppt.ai.config.v1')")
            p.click('#doom-launch');assert 'GROUP BY' not in p.locator('#doom-messages').inner_text();p.click('.doom-close')
            nav(p,'jobs');p.get_by_role('button',name='Prepare Cover Letter').click();assert p.locator('#af-name').input_value()=='Second QA Candidate';assert not p.locator('#af-education').input_value();p.evaluate('closeAutoFillModal()')
        check('PS01 PS03 PS11 second account isolation',account)
        a=create()
        def admin():
            a.click('.ps-header-actions [data-ps-auth=login]');a.fill('#login-email','admin@example.test');a.fill('#login-password','Test-account-1234');a.click('#form-login button[type=submit]');a.locator('#ps-admin-dialog').wait_for(state='visible')
            a.click('[data-admin-page=health]');a.get_by_role('button',name='Run check').click()
            a.wait_for_function("document.querySelector('#admin-health [role=status]').textContent.includes('responded')")
            assert 'No supported AI provider configured' in a.locator('#admin-health').inner_text();screenshot(a,'PS08-admin-health')
            a.click('[data-admin-page=notices]');a.locator('#ps-notice-form [name=title]').fill('QA notice');a.locator('#ps-notice-form [name=body]').fill('Test')
            a.get_by_role('button',name='Save announcement').click();a.locator('#ps-notice-list').get_by_text('QA notice').wait_for()
            a.once('dialog',lambda d:d.accept());a.get_by_role('button',name='Delete',exact=True).click();a.wait_for_function("document.querySelector('#ps-notice-status').textContent.includes('No announcements')")
            a.click('[data-admin-page=history]');a.click('#ps-admin-refresh');a.wait_for_function("document.querySelector('#ps-admin-log').textContent.includes('Announcement deleted')")
            assert 'Announcement saved' in a.locator('#ps-admin-log').inner_text();screenshot(a,'PS09-admin-notice-history')
        check('PS08 PS09 admin configuration and announcements',admin)
        b.close()
    print('Browser page errors:',errors,flush=True)
    if errors or any(x[1]=='FAIL' for x in SEEN):sys.exit(1)

if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        env={**os.environ,'GEMINI_API_KEY':'retired-test-key'}
        for k in ('GROQ_API_KEY','OPENROUTER_API_KEY'):env.pop(k,None)
        with open(EVIDENCE/'server.log','w') as log:
            s=Popen([sys.executable,'tests/study_server.py',str(Path(tmp)/'test.pptx')],cwd=ROOT,env=env,stdout=PIPE,stderr=log,text=True)
            try:
                base=s.stdout.readline().strip();assert base.startswith('http'),base
                main(base)
            finally:s.terminate()
