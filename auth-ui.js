/* Server-account mode is opt-in locally and mandatory when hosted. */
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const legacy = {checkSavedSession,submitLogin,submitRegister,handleLogout,quickLoginAs,saveProfileSettings,updateAccountPassword,getOrCreateUserData};
    let mode='pending', account=null, profileData=null, busy=false, operation=0;
    async function request(path, body) {
        const opts={credentials:'same-origin',cache:'no-store'};
        if(body!==undefined){opts.method='POST';opts.headers={'Content-Type':'application/json'};opts.body=JSON.stringify(body);}
        const r=await fetch('/api/'+path,opts);
        let j;try{j=await r.json();}catch(_){throw Error('Account service unavailable.');}
        if(!r.ok){const e=Error(j.error||'Account request failed');e.status=r.status;throw e;}
        return j;
    }
    function message(text,type='error'){showAuthAlert(String(text),type);}
    function hideAdmin(){const dialog=$('ps-admin-dialog');if(dialog?.open)dialog.close();$('ps-admin-button').hidden=true;}
    function signedOut() {
        account=null;profileData=null;hideAdmin();
        window.PrepAvatar?.clearConfig?.();
        AppState.currentUser=null;AppState.currentUserData=null;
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
        account=u;profileData=profileFor(u);
        AppState.currentUser={id:u.id,name:u.name,email:u.email,domain:u.domain,role:u.role};
        AppState.jobsList=[];if($('dash-recent-list'))$('dash-recent-list').replaceChildren();
        updateNavUserPill();applyUserDataToUI(profileData);
        window.PrepAvatar?.refreshConfig?.();window.PrepAIConfig?.refreshStatus?.();
        $('ps-admin-button').hidden=u.role!=='admin';
        if(go)navigateTo('dashboard');
    }
    const ready=(async()=>{
        try {
            const s=await request('auth/status');
            if(!['demo','server'].includes(s.mode))throw Error('Invalid account mode.');
            mode=s.mode;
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
        if(kind==='register'){data.name=$('reg-name').value.trim();data.domain=$('reg-domain').value.trim();}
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
        if(await ready==='demo')return legacy.handleLogout();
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
    async function loadAdmin(){
        if(account?.role!=='admin')return;
        adminStatus.textContent='Loading accounts…';list.replaceChildren();
        try{
            const j=await request('admin/users');
            for(const u of j.users){
                const row=document.createElement('tr');cell(row,u.name);cell(row,u.email);cell(row,u.role);cell(row,u.active?'Active':'Disabled');
                const action=cell(row,'');
                if(u.role==='user'){
                    const b=document.createElement('button');b.type='button';b.className='btn btn-secondary btn-sm';b.textContent=u.active?'Disable':'Enable';
                    b.addEventListener('click',async()=>{
                        if(u.active&&!confirm('Disable this account and sign out its existing sessions?'))return;
                        b.disabled=true;
                        try{await request('admin/users/status',{id:u.id,active:!u.active});await loadAdmin();}
                        catch(e){adminStatus.textContent=e.message;b.disabled=false;}
                    });action.append(b);
                }else action.textContent='Protected';
                list.append(row);
            }
            adminStatus.textContent=j.users.length+(j.users.length===1?' account':' accounts');
        }catch(e){adminStatus.textContent=e.message;}
    }
    adminButton.addEventListener('click',()=>{if(account?.role==='admin'){dialog.showModal();loadAdmin();}});
    $('ps-admin-close').addEventListener('click',()=>dialog.close());
    $('ps-admin-refresh').addEventListener('click',loadAdmin);
    window.PrepServerAuth={mode:()=>mode,account:()=>account};
})();
