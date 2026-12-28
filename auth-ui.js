/* Server-account mode is opt-in locally and mandatory when hosted. */
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const legacy = {checkSavedSession,submitLogin,submitRegister,handleLogout,quickLoginAs,saveProfileSettings,updateAccountPassword,getOrCreateUserData};
    let mode='pending', account=null, profileData=null, busy=false, operation=0;
    async function request(path, body) {
        const opts={credentials:'same-origin',cache:'no-store'};
        if(body!==undefined){opts.method='POST';opts.headers={'Content-Type':'application/json'};opts.body=JSON.stringify(body);}
        const controller=new AbortController();
        opts.signal=controller.signal;
        const timer=setTimeout(()=>controller.abort(),25000);
        try{
            const r=await fetch('/api/'+path,opts);
            let j;try{j=await r.json();}catch(_){const e=Error('Account service returned an invalid response (HTTP '+r.status+').');e.status=r.status;throw e;}
            if(!r.ok){const e=Error(j.error||'Account request failed (HTTP '+r.status+').');e.status=r.status;throw e;}
            return j;
        }catch(e){
            if(controller.signal.aborted)throw Error('Account request timed out. Check your connection and retry.');
            if(e instanceof TypeError)throw Error('Account service could not be reached.');
            throw e;
        }finally{clearTimeout(timer);}
    }
    function message(text,type='error'){showAuthAlert(String(text),type);}
    function hideAdmin(){const dialog=$('ps-admin-dialog');if(dialog?.open)dialog.close();$('ps-admin-button').hidden=true;}
    function signedOut() {
        account=null;profileData=null;hideAdmin();clearUserNotices();
        window.PrepAIConfig?.clearBrowserKeys?.(); window.PrepJobs?.clearAccount?.();
        window.PrepDeck?.clear();
        $('ps-feedback-button').hidden=true;
        if($('ps-feedback-dialog').open)$('ps-feedback-dialog').close();
        $('ps-feedback-text').value='';
        for(const id of ['ps-account-counts','ps-inbox','ps-module-list','ps-services'])$(id).replaceChildren();
        list.replaceChildren(); $('ps-admin-log').replaceChildren(); users=[]; loadId++;
        $('ps-admin-search').value=''; $('ps-admin-filter').value='';
        window.PrepAvatar?.clearConfig?.();
        AppState.currentUser=null;AppState.currentUserData=null;window.PrepDoom?.accountChanged?.();window.rmAccountChanged?.();
        AppState.jobsList=[];AppState.currentDeck=null;AppState.currentUserResumeData=null;
        updateNavUserPill();navigateTo('login');
    }
    function profileFor(u) {
        const p=u.profile||{};
        return {id:u.id,name:u.name,email:u.email,domain:u.domain,targetRole:p.targetRole||u.domain,initial:u.name.charAt(0).toUpperCase(),defaultTrack:'technical',
            metrics:{overall:'—',overallSub:'Start a practice session',interviews:'0 Completed',interviewsSub:'No sessions yet',ats:'Not assessed',jobs:'0 Found',jobsSub:'Search to find opportunities',pptCount:0},
            recentActivities:[],jobsList:[],rawResumeText:'',
            executiveResume:{name:u.name.toUpperCase(),email:u.email,title:p.targetRole||u.domain,phone:p.phone||'',location:p.location||'',linkedinUrl:p.linkedinUrl||'',githubUrl:p.githubUrl||'',summary:p.summary||'',skills:{languages:p.languages||'',tools:p.tools||'',disciplines:p.tools||''},education:[{institution:p.institution||'',degree:p.degree||'',year:p.year||'',gpa:p.gpa||''}],experience:[],projects:[]}};
    }
    function activate(u, go=true) {
        if(!u||typeof u.id!=='string'||typeof u.email!=='string')throw Error('Invalid account response.');
        account={...u,paused:u.paused||account?.paused||[]};profileData=profileFor(u);
        $('ps-feedback-button').hidden=false;
        const changed=AppState.currentUser?.id!==u.id;
        AppState.currentUser={id:u.id,name:u.name,email:u.email,domain:u.domain,role:u.role};
        if(changed)window.PrepJobs?.clearAccount?.(); window.PrepDoom?.accountChanged?.();
        AppState.jobsList=[];if($('dash-recent-list'))$('dash-recent-list').replaceChildren();
        updateNavUserPill();applyUserDataToUI(profileData);
        if(u.access==='full'||u.role==='admin'){window.PrepAvatar?.refreshConfig?.();window.PrepAIConfig?.refreshStatus?.();}
        $('ps-admin-button').hidden=u.role!=='admin';
        if(go){navigateTo('dashboard');if(u.role==='admin')openAdminWorkspace();}
        if(u.role==='admin')clearUserNotices();else loadUserNotices();
    }
    const ready=(async()=>{
        try {
            const s=await request('auth/status');
            if(!['demo','server'].includes(s.mode))throw Error('Invalid account mode.');
            mode=s.mode; window.PrepAIConfig?.setAccountMode?.(mode);
            if(mode==='server'){
                $('reg-password').minLength=12;$('reg-password').placeholder='At least 12 characters';
                $('api-keys-btn').hidden=true;
                const note=document.querySelector('.auth-note');
                if(note)note.textContent='Your account is stored on the server. Some practice data may remain on this device. Use a unique password.';
            }
            return mode;
        }catch(e){mode='unavailable';return mode;}
    })();
    checkSavedSession=async function(){
        const m=await ready;
        if(m==='demo')return legacy.checkSavedSession();
        signedOut();
        if(m!=='server')return;
        const t=++operation;
        try{const j=await request('auth/session');if(t===operation)activate(j.user);}
        catch(e){if(e.status!==401)console.warn('Server session unavailable');}
    };
    async function auth(kind){
        const m=await ready;
        if(m==='demo')return kind==='login'?legacy.submitLogin():legacy.submitRegister();
        if(m!=='server'){message('Account service unavailable. Refresh once the server is running.');return;}
        if(busy)return;busy=true;const t=++operation;
        const prefix=kind==='login'?'login':'reg';
        const data={email:$(prefix+'-email').value.trim(),password:$(prefix+'-password').value};
        if(kind==='register'){data.name=$('reg-name').value.trim();data.domain='';data.age=$('reg-age').valueAsNumber;data.education=$('reg-education').value;}
        const button=document.querySelector('#form-'+(kind==='login'?'login':'register')+' button[type=submit]');
        if(button)button.disabled=true;
        try{const j=await request('auth/'+kind,data);if(t===operation){$(prefix+'-password').value='';activate(j.user);}}
        catch(e){if(t===operation)message(e.message);}
        finally{busy=false;if(button)button.disabled=false;}
    }
    submitLogin=()=>auth('login');
    submitRegister=()=>auth('register');
    quickLoginAs=async function(...args){if(await ready==='demo')return legacy.quickLoginAs(...args);message('Sign in using your account.');};
    handleLogout=async function(){
        if(await ready==='demo'){window.PrepDeck?.clear();window.PrepAIConfig?.clearBrowserKeys?.();window.PrepJobs?.clearAccount?.();return legacy.handleLogout();}
        try{await request('auth/logout',{});operation++;signedOut();showToast('Signed out.','success');}
        catch(e){showToast('Sign out could not be confirmed. Try again.','warn');}
    };
    getOrCreateUserData=function(...args){
        if(mode==='demo'||mode==='pending')return legacy.getOrCreateUserData(...args);
        return profileData;
    };
    saveProfileSettings=async function(){
        if(await ready==='demo')return legacy.saveProfileSettings();
        if(!account)return;
        if($('spane-security').classList.contains('active'))return updateAccountPassword();
        const val=id=>$(id)?.value?.trim()||'';
        const ids={targetRole:'target-role',phone:'phone',location:'location',linkedinUrl:'linkedin',githubUrl:'github',summary:'summary',institution:'institution',degree:'degree',year:'year',gpa:'gpa',languages:'skills-languages',tools:'skills-tools'};
        const data={name:val('set-name'),domain:val('set-domain'),profile:Object.fromEntries(Object.entries(ids).map(([k,v])=>[k,val('set-'+v)]))};
        try{const j=await request('auth/profile',data);if(account?.id!==j.user.id)return;activate(j.user,false);closeProfileSettingsModal();showToast('Profile saved to your account.','success');}
        catch(e){showToast(e.message,'error');}
    };
    updateAccountPassword=async function(){
        if(await ready==='demo')return legacy.updateAccountPassword();
        if(!account)return;
        const p=$('set-new-pw').value;
        if(p!==$('set-confirm-pw').value){showToast('New passwords do not match.','error');return;}
        try{await request('auth/password',{current:$('set-current-pw').value,password:p});for(const id of ['set-current-pw','set-new-pw','set-confirm-pw'])$(id).value='';closeProfileSettingsModal();showToast('Password updated; other sessions signed out.','success');}
        catch(e){showToast(e.message,'error');}
    };
    const adminButton=$('ps-admin-button'), dialog=$('ps-admin-dialog'), list=$('ps-admin-users'), adminStatus=$('ps-admin-status');
    const cell=(parent,text)=>{const e=document.createElement('td');e.textContent=String(text);parent.append(e);return e;};
    let users=[],loadId=0;
    const actions={pause_module:'Paused module',resume_module:'Resumed module',resolve:'Resolved feedback',reopen:'Reopened feedback',disable:'Disable', enable:'Enable',sign_out:'Sign out everywhere',reset_details:'Reset study details',announcement_saved:'Announcement saved',announcement_deleted:'Announcement deleted'};
    const filter=$('ps-admin-filter'), search=$('ps-admin-search');
    function renderUsers(){
        const query=search.value.trim().toLowerCase();
        const results=users.filter(u=>(!query||(u.name+' '+u.email).toLowerCase().includes(query)) &&
            (!filter.value || (filter.value==='disabled'?!u.active:u.access===filter.value)));
        list.replaceChildren();
        for(const u of results){
            const row=document.createElement('tr');
            cell(row,u.name);cell(row,u.email);cell(row,u.role);
            const level=window.PrepStudy?.educationLabel(u.education);
            const access=u.role==='admin'||u.access==='full'?'Full':u.access==='student'?'Study tools':'Details needed';
            cell(row,level?[access,u.age_band==='adult'?'18+':'Under 18',level].join(' · '):access);
            cell(row,u.active?'Active':'Disabled');
            const action=cell(row,'');
            if(u.role==='user'){
                for(const key of [u.active?'disable':'enable','sign_out','reset_details']){
                    const b=document.createElement('button');
                    b.type='button';b.className='btn btn-secondary btn-sm';b.textContent=actions[key];
                    b.onclick=async()=>{
                        const statusChange=key==='enable'||key==='disable';
                        const detail=key==='reset_details'?' This signs the user out. They must re-enter age and education at next login.':'';
                        if(key!=='enable'&&!confirm(actions[key]+' for '+u.email+'?'+detail))return;
                        b.disabled=true;
                        try{
                            await request('admin/users/'+(statusChange?'status':'action'),
                                statusChange?{id:u.id,active:!u.active}:{id:u.id,action:key});
                            await loadAdmin();
                        }catch(e){adminStatus.textContent=e.message;b.disabled=false;}
                    };
                    action.append(b);
                }
            }else action.textContent='Protected';
            const columns = ['Name','Email','Role','Access','Status','Actions'];
            Array.from(row.cells).forEach((td,i)=>{td.dataset.label=columns[i];});
            list.append(row);
        }
        adminStatus.textContent=results.length+(query||filter.value?' of '+users.length:'')+
            (users.length===1?' account':' accounts')+(users.length===500?' (latest 500)':'');
    }
    filter.addEventListener('change',renderUsers);
    search.addEventListener('input',renderUsers);
    function page(name){
        dialog.scrollTop=0;
        for(const btn of document.querySelectorAll('[data-admin-page]')){
            const active=btn.dataset.adminPage===name;
            $('admin-'+btn.dataset.adminPage).hidden=!active;
            btn.setAttribute('aria-pressed',String(active));
        }
    }
    for(const btn of document.querySelectorAll?.('[data-admin-page]')||[]){
        btn.onclick=()=>page(btn.dataset.adminPage);
    }
    const modules={ppt:'AI PPT Maker',doom:'Doom',interview:'Mock Interview',gd:'Group Discussion',jam:'JAM',resume:'ATS Resume',jobs:'Job Matcher'};
    function control(parent,title,caption,buttonText,path,data,warning){
        const box=document.createElement('article'),text=document.createElement('div');
        const heading=document.createElement('strong'),info=document.createElement('p');
        heading.textContent=title;info.textContent=caption;
        const button=document.createElement('button');button.className='btn btn-sm btn-secondary';
        button.type='button';button.textContent=buttonText;
        button.onclick=async()=>{
            if(warning&&!confirm(warning))return;
            button.disabled=true;
            try{await request(path,data);await loadAdmin();}
            catch(e){adminStatus.textContent=e.message;button.disabled=false;}
        };
        text.append(heading,info);box.append(text,button);parent.append(box);
    }
    function renderOverview(data){
        const totals=$('ps-account-counts'),controls=$('ps-module-list'),inbox=$('ps-inbox');
        totals.replaceChildren();controls.replaceChildren();inbox.replaceChildren();
        if(data.counts){
            for(const [key,label] of Object.entries({total:'Accounts',active:'Active',student:'Study only',pending:'Details needed'})){
                const item=document.createElement('div'),number=document.createElement('strong');
                number.textContent=data.counts[key];item.append(number,label);totals.append(item);
            }
        }
        account.paused=data.paused||[];
        $('ps-admin-filter').title='Filter the latest 500 registered accounts';
        for(const [module,name] of Object.entries(modules)){
            const paused=account.paused.includes(module);
            control(controls,name,paused?'Paused':'Available',paused?'Resume':'Pause','admin/module',
                {module,enabled:paused},(paused?'Resume ':'Pause ')+name+' for all accounts?');
        }
        $('ps-services').textContent=[data.database?data.database+' connected':'',
            ...Object.entries(data.service_details||data.services||{}).map(([name,value])=>name+': '+(typeof value==='boolean'?(value?'configured':'not configured'):value)),
            'Configuration does not confirm live service availability.'].filter(Boolean).join(' · ');
        for(const entry of data.feedback||[]){
            control(inbox,entry.name+' · '+new Date(entry.created*1000).toLocaleString()+(entry.resolved?' · Resolved':''),entry.body,
                entry.resolved?'Reopen':'Mark resolved','admin/feedback',{id:entry.id,resolved:!entry.resolved});
        }
        if(!inbox.children.length)inbox.textContent='No feedback yet.';
    }
    async function loadAdmin(){
        if(account?.role!=='admin')return;
        const id=++loadId, log=$('ps-admin-log');
        adminStatus.textContent='Loading accounts…';
        try{
            const j=await request('admin/users');
            if(id!==loadId || account?.role!=='admin')return;
            if(!Array.isArray(j.users))throw Error('Invalid account list received.');
            users=j.users;log.replaceChildren();renderUsers();renderOverview(j);renderAcademics();
            for(const entry of j.events||[]){
                const li=document.createElement('li');
                li.textContent=[new Date(entry.created*1000).toLocaleString(),entry.actor,actions[entry.action]||('Action: '+String(entry.action||'unknown')),entry.target].join(' · ');
                log.append(li);
            }
            if(!log.children.length)log.textContent='No recent changes.';
        }catch(e){if(id===loadId && account?.role==='admin')adminStatus.textContent=e.message+(users.length?' Showing previously loaded accounts.':'');}
    }
    async function completeStudies(age,education){
        const id=account?.id;
        const result=await request('auth/academics',{age,education});
        if(account?.id===id && id===result.user.id)activate(result.user);
    }
    // Dedicated admin workspace: reuse authenticated controls, not student metrics.
    const adminStyle=document.createElement('style');
    adminStyle.textContent=`
      #ps-admin-dialog[open].admin-workspace{position:fixed;inset:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;border:0;border-radius:0;background:#f5f7fb;color:#182230;padding:clamp(16px,3vw,40px);overflow:auto;box-sizing:border-box}
      #ps-admin-dialog.admin-workspace .ps-admin-header{background:white;border:1px solid #dce3ef;border-radius:12px;padding:20px;margin-bottom:16px}
      #ps-admin-dialog.admin-workspace .admin-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0}
      #ps-admin-dialog.admin-workspace .admin-tabs button{padding:12px 18px;border-radius:8px}
      #ps-admin-dialog.admin-workspace .admin-page:not([hidden]){background:white;border:1px solid #dce3ef;border-radius:12px;padding:clamp(12px,2vw,24px)}
      #ps-admin-dialog.admin-workspace .ps-admin-actions{position:sticky;bottom:0;background:#f5f7fb;padding:12px 0}
      #ps-admin-dialog.admin-workspace #ps-account-counts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px}
      #ps-admin-dialog.admin-workspace #ps-account-counts>div{background:white;border:1px solid #dce3ef;border-radius:12px;padding:18px}
      #ps-admin-dialog.admin-workspace #ps-account-counts strong{display:block;font-size:1.8rem;color:#2459d3}
    `;
    adminStyle.textContent+=`
      #ps-admin-dialog[open].admin-workspace{display:grid;grid-template-columns:minmax(170px,220px) minmax(0,1fr);grid-template-rows:auto auto 1fr auto;gap:16px;align-content:start}
      #ps-admin-dialog.admin-workspace .ps-admin-header{grid-column:1/-1;margin:0}
      #ps-admin-dialog.admin-workspace #ps-account-counts{grid-column:2;grid-row:2}
      #ps-admin-dialog.admin-workspace .admin-tabs{grid-column:1;grid-row:2/4;flex-direction:column;align-items:stretch;align-self:start;margin:0;background:white;padding:12px;border-radius:12px}
      #ps-admin-dialog.admin-workspace .admin-tabs button{text-align:left}
      #ps-admin-dialog.admin-workspace .admin-page:not([hidden]){grid-column:2;grid-row:3;min-width:0;align-self:start}
      #ps-admin-dialog.admin-workspace .ps-admin-actions{grid-column:1/-1}
      @media(max-width:700px){#ps-admin-dialog[open].admin-workspace{display:block}#ps-admin-dialog.admin-workspace .admin-tabs{flex-direction:row;margin:12px 0}#ps-admin-dialog.admin-workspace #ps-account-counts{margin-top:12px}}
    `;
    document.head.append(adminStyle);
    const academicTab=document.createElement('button');
    academicTab.type='button';academicTab.dataset.adminPage='academics';academicTab.textContent='Academics';academicTab.setAttribute('aria-pressed','false');
    const academicSection=document.createElement('section');
    academicSection.id='admin-academics';academicSection.className='admin-page';academicSection.hidden=true;
    const academicHeading=document.createElement('h3');academicHeading.textContent='Academic and access distribution';
    const academicNote=document.createElement('p');academicNote.textContent='Based on the loaded accounts (up to 500). No exact birth dates are displayed.';
    const academicStats=document.createElement('div');
    academicSection.append(academicHeading,academicNote,academicStats);
    dialog.querySelector('.admin-tabs').append(academicTab);
    dialog.querySelector('.ps-admin-actions').before(academicSection);
    academicTab.onclick=()=>{page('academics');renderAcademics();};
    function renderAcademics(){
        academicStats.replaceChildren();
        const groups=new Map();
        for(const u of users){
            if(u.role==='admin')continue;
            const label=window.PrepStudy?.educationLabel(u.education)||'Details needed';
            const band=u.age_band==='adult'?'18+':u.age_band?'Under 18':'Age unknown';
            const key=label+' · '+band;
            groups.set(key,(groups.get(key)||0)+1);
        }
        for(const [label,count] of [...groups].sort((a,b)=>b[1]-a[1])){
            const line=document.createElement('p');line.textContent=label+': '+count;academicStats.append(line);
        }
        if(!groups.size)academicStats.textContent='No academic details available.';
    }
    const healthTab=document.createElement('button');
    healthTab.type='button';healthTab.dataset.adminPage='health';healthTab.textContent='System health';healthTab.setAttribute('aria-pressed','false');
    const healthSection=document.createElement('section');
    healthSection.id='admin-health';healthSection.className='admin-page';healthSection.hidden=true;
    const healthTitle=document.createElement('h3');healthTitle.textContent='System health';
    const healthResult=document.createElement('p');healthResult.setAttribute('role','status');healthResult.textContent='Select Run check to verify the administrative API.';
    const healthButton=document.createElement('button');healthButton.type='button';healthButton.className='btn btn-secondary';healthButton.textContent='Run check';
    healthSection.append(healthTitle,healthResult,healthButton);
    dialog.querySelector('.admin-tabs').append(healthTab);
    dialog.querySelector('.ps-admin-actions').before(healthSection);
    healthTab.onclick=()=>page('health');
    healthButton.onclick=async()=>{
        if(account?.role!=='admin')return;
        healthButton.disabled=true;healthResult.textContent='Checking…';
        const started=performance.now();
        try{
            const data=await request('admin/users');
            healthResult.textContent='Administrative API responded in '+Math.round(performance.now()-started)+' ms. Database: '+(data.database||'not reported')+'. '+Object.entries(data.service_details||data.services||{}).map(([name,value])=>name+': '+(typeof value==='boolean'?(value?'configured':'not configured'):value)).join(' · ')+'. External provider availability is not verified.';
        }catch(e){healthResult.textContent='Check failed: '+e.message;}
        finally{healthButton.disabled=false;}
    };
    const noticeTab=document.createElement('button');
    noticeTab.type='button';noticeTab.dataset.adminPage='notices';noticeTab.textContent='Announcements';noticeTab.setAttribute('aria-pressed','false');
    const noticeSection=document.createElement('section');
    noticeSection.id='admin-notices';noticeSection.className='admin-page';noticeSection.hidden=true;
    noticeSection.innerHTML='<h3>Announcements</h3><form id="ps-notice-form" style="display:grid;gap:12px;max-width:700px"><label>Title<input name="title" required maxlength="150" style="display:block;width:100%"></label><label>Message<textarea name="body" required maxlength="3000" rows="5" style="display:block;width:100%"></textarea></label><label>Audience<select name="audience"><option value="all">All users</option><option value="adult">Eligible adults</option><option value="study">Study-only accounts</option></select></label><label><input type="checkbox" name="published"> Published</label><div><button type="submit" class="btn btn-primary">Save announcement</button> <button type="button" id="ps-notice-new" class="btn btn-secondary">New / clear</button></div></form><p id="ps-notice-status" role="status"></p><div id="ps-notice-list"></div>';
    dialog.querySelector('.admin-tabs').append(noticeTab);
    dialog.querySelector('.ps-admin-actions').before(noticeSection);
    const nf=$('ps-notice-form'), ns=$('ps-notice-status'), nl=$('ps-notice-list');
    let noticeId=null,noticeBusy=false,noticeVersion=0;
    function clearNotice(){noticeId=null;nf.reset();}
    $('ps-notice-new').onclick=clearNotice;
    async function loadNotices(){
        if(account?.role!=='admin')return;
        const owner=account.id,version=++noticeVersion;
        ns.textContent='Loading announcements…';
        try{
            const data=await request('admin/announcements');
            if(account?.id!==owner||version!==noticeVersion)return;
            if(!Array.isArray(data.announcements))throw Error('Invalid announcement response.');
            nl.replaceChildren();
            for(const n of data.announcements){
                const item=document.createElement('article');item.style.cssText='border:1px solid #dce3ef;border-radius:10px;padding:14px;margin:10px 0;overflow-wrap:anywhere';
                const heading=document.createElement('h4');heading.textContent=n.title;
                const meta=document.createElement('p');meta.textContent=(n.published?'Published':'Draft')+' · '+({all:'All users',adult:'Eligible adults',study:'Study-only accounts'}[n.audience]||n.audience);
                const body=document.createElement('p');body.textContent=n.body;body.style.whiteSpace='pre-wrap';
                const edit=document.createElement('button');edit.type='button';edit.className='btn btn-secondary';edit.textContent='Edit';
                edit.onclick=()=>{if(noticeBusy)return;noticeId=n.id;nf.elements.title.value=n.title;nf.elements.body.value=n.body;nf.elements.audience.value=n.audience;nf.elements.published.checked=!!n.published;nf.scrollIntoView({block:'nearest'});};
                const remove=document.createElement('button');remove.type='button';remove.className='btn btn-secondary';remove.textContent='Delete';
                remove.onclick=async()=>{if(noticeBusy||account?.id!==owner||!confirm('Delete this announcement?'))return;noticeBusy=true;remove.disabled=true;try{await request('admin/announcements/delete',{id:n.id});if(account?.id===owner){if(noticeId===n.id)clearNotice();await loadNotices();}}catch(e){if(account?.id===owner)ns.textContent=e.message;}finally{noticeBusy=false;remove.disabled=false;}};
                item.append(heading,meta,body,edit,remove);nl.append(item);
            }
            ns.textContent=data.announcements.length?'Announcements loaded.':'No announcements yet.';
        }catch(e){if(account?.id===owner&&version===noticeVersion)ns.textContent=e.message;}
    }
    nf.onsubmit=async e=>{
        e.preventDefault();if(noticeBusy||account?.role!=='admin')return;
        const owner=account.id,button=nf.querySelector('[type=submit]');noticeBusy=true;button.disabled=true;
        const payload={title:nf.elements.title.value,body:nf.elements.body.value,audience:nf.elements.audience.value,published:nf.elements.published.checked};
        if(noticeId)payload.id=noticeId;
        try{await request('admin/announcements',payload);if(account?.id===owner){clearNotice();await loadNotices();}}
        catch(e){if(account?.id===owner)ns.textContent=e.message;}
        finally{noticeBusy=false;button.disabled=false;}
    };
    noticeTab.onclick=()=>{page('notices');clearNotice();nl.replaceChildren();loadNotices();};
    const userNotices=document.createElement('section');
    userNotices.id='ps-user-announcements';userNotices.hidden=true;
    userNotices.style.cssText='margin:16px 0;padding:16px;border:1px solid var(--border,#cbd5e1);border-radius:12px;overflow-wrap:anywhere';
    const userNoticeHeading=document.createElement('h3');userNoticeHeading.textContent='Announcements';
    const userNoticeRefresh=document.createElement('button');userNoticeRefresh.type='button';userNoticeRefresh.className='btn btn-secondary';userNoticeRefresh.textContent='Refresh notices';
    const userNoticeStatus=document.createElement('p');userNoticeStatus.setAttribute('role','status');
    const userNoticeList=document.createElement('div');
    userNotices.append(userNoticeHeading,userNoticeRefresh,userNoticeStatus,userNoticeList);
    $('view-dashboard').prepend(userNotices);
    let userNoticeVersion=0;
    function clearUserNotices(){
        userNoticeVersion++;userNotices.hidden=true;userNoticeList.replaceChildren();userNoticeStatus.textContent='';userNoticeRefresh.disabled=false;
    }
    async function loadUserNotices(){
        if(!account||account.role==='admin')return;
        const owner=account.id,access=account.access,version=++userNoticeVersion;
        userNoticeList.replaceChildren();userNotices.hidden=false;userNoticeRefresh.disabled=true;userNoticeStatus.textContent='Loading announcements…';
        try{
            const data=await request('auth/announcements');
            if(account?.id!==owner||account.access!==access||version!==userNoticeVersion)return;
            if(!Array.isArray(data.announcements))throw Error('Invalid announcement response.');
            for(const n of data.announcements){
                const item=document.createElement('article');item.style.cssText='padding:12px 0;border-bottom:1px solid var(--border,#cbd5e1)';
                const title=document.createElement('h4');title.textContent=n.title;
                const body=document.createElement('p');body.textContent=n.body;body.style.whiteSpace='pre-wrap';
                const date=document.createElement('small');date.textContent=Number.isFinite(n.updated)?'Updated '+new Date(n.updated*1000).toLocaleDateString():'';
                item.append(title,body,date);userNoticeList.append(item);
            }
            userNoticeStatus.textContent=data.announcements.length?'':'No announcements at present.';
        }catch(e){if(account?.id===owner&&version===userNoticeVersion)userNoticeStatus.textContent='Announcements could not be loaded. Refresh to retry.';}
        finally{if(version===userNoticeVersion)userNoticeRefresh.disabled=false;}
    }
    userNoticeRefresh.onclick=loadUserNotices;
    const noticeNavigate=navigateTo;
    navigateTo=function(view){const result=noticeNavigate.apply(this,arguments);if(view==='dashboard'&&account&&account.role!=='admin')loadUserNotices();return result;};
    function openAdminWorkspace(){
        if(account?.role!=='admin')return;
        dialog.classList.add('admin-workspace');
        $('ps-admin-title').textContent='PrepSmart AI | Administrator workspace';
        $('ps-admin-close').textContent='Sign out';
        page('accounts');
        if(!dialog.open)dialog.showModal();
        loadAdmin();
    }
    dialog.addEventListener('cancel',event=>{if(account?.role==='admin')event.preventDefault();});
    adminButton.addEventListener('click',openAdminWorkspace);
    $('ps-admin-close').addEventListener('click',()=>{if(account?.role==='admin')handleLogout();else dialog.close();});
    $('ps-admin-refresh').addEventListener('click',loadAdmin);
    $('ps-feedback-button').onclick=()=>{
        if(!account)return;
        $('ps-feedback-error').textContent='';
        $('ps-feedback-dialog').showModal();
    };
    $('ps-feedback-close').onclick=()=>$('ps-feedback-dialog').close();
    $('ps-feedback-form').onsubmit=async event=>{
        event.preventDefault();
        const button=event.submitter,owner=account?.id;
        if(!owner||button.disabled)return;
        button.disabled=true;
        try{
            await request('auth/feedback',{message:$('ps-feedback-text').value});
            if(owner!==account?.id)return;
            $('ps-feedback-text').value='';$('ps-feedback-dialog').close();showToast('Thank you for your feedback.','success');
        }catch(e){$('ps-feedback-error').textContent=e.message;}
        finally{button.disabled=false;}
    };
    window.PrepServerAuth={mode:()=>mode,account:()=>account,completeStudies};
})();
