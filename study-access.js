/* The server decides access for hosted accounts. Local demo mode mirrors its UI. */
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const dialog = $('ps-study-dialog'), form = $('ps-study-form');
    const fields = $('reg-studies').cloneNode(true);
    fields.id = 'existing-studies';
    for (const field of fields.querySelectorAll('[id]')) field.id = field.id.replace('reg-', 'existing-');
    $('ps-study-fields').append(fields);
    const labels = new Map(Array.from($('reg-education').options, o => [o.value, o.text]));
    const guarded = new Set(['interview','gd','jam','resume','jobs']);
    const demo = () => window.PrepServerAuth?.mode() === 'demo';
    function demoDetails(prefix = 'reg') {
        const age = $(prefix+'-age').valueAsNumber, education = $(prefix+'-education').value;
        if (!Number.isInteger(age) || age < 1 || age > 120 || !education || !labels.has(education)) return null;
        return {education, age_band:age < 18 ? 'under18' : 'adult',
            access:age < 18 || education === 'school' ? 'student' : 'full'};
    }
    function access() {
        if (!AppState.currentUser) return 'guest';
        const u = demo() ? AppState.currentUser.study : window.PrepServerAuth?.account();
        return u?.role === 'admin' ? 'full' : u?.access || 'pending';
    }
    const limited = () => ['student','pending'].includes(access());
    function show(pending) {
        $('ps-study-title').textContent = pending ? 'Complete your study details' : 'This tool is locked';
        $('ps-study-message').textContent = pending ?
            'Choose your current level so we can show the right tools.' :
            'This tool is available to people aged 18 or older who have completed Class 10. You can still ask Doom, create slides and prepare from your own PowerPoint. For corrections, contact your administrator.';
        $('ps-study-actions').hidden = pending;
        form.hidden = !pending;
        if (!dialog.open) dialog.showModal();
    }
    function blocked(module) {
        if (module && paused(module)) {
            showToast('This module is temporarily paused.','info');
            return true;
        }
        if (!limited()) return !AppState.currentUser;
        if (module === 'ppt' || module === 'doom') return false;
        show(access() === 'pending');
        return true;
    }
    let current = '';
    function sync() {
        const key = (AppState.currentUser?.id || AppState.currentUser?.email || '') + '/' + access();
        if (current === key) return;
        current = key;
        if (dialog.open) dialog.close();
        form.reset();
        $('ps-study-error').textContent = '';
        $('reg-age').value = $('reg-education').value = '';
        document.body.classList.toggle('ps-limited', limited());
        $('ps-study-intro').hidden = !limited();
        for (const el of document.querySelectorAll('.nav-btn[data-view], #view-dashboard .feature-card')) {
            const view = el.dataset.view || el.getAttribute('onclick')?.match(/navigateTo\('([a-z]+)'\)/)?.[1];
            if (!guarded.has(view)) continue;
            el.querySelector('.study-lock')?.remove();
            if (limited()) {
                const badge = document.createElement('span');
                badge.className = 'study-lock';
                badge.textContent = 'Locked';
                (el.querySelector('.card-action') || el).append(badge);
            }
        }
        if (access() === 'pending') show(true);
    }
    const paused = module => window.PrepServerAuth?.account()?.paused?.includes(module);
    const nav = navigateTo;
    navigateTo = function(view) {
        sync();
        if (guarded.has(view) && blocked()) return;
        if (paused(view)) return showToast('This module is temporarily paused.','info');
        return nav.apply(this,arguments);
    };
    $('study-close').onclick = () => dialog.close();
    $('study-ppt').onclick = () => {dialog.close(); navigateTo('ppt');};
    $('study-doom').onclick = () => {if ($('doom-panel').hidden) $('doom-launch').click();};
    $('study-logout').onclick = () => handleLogout();
    dialog.addEventListener('cancel', e => {if (access() === 'pending') e.preventDefault();});
    form.addEventListener('submit', async e => {
        e.preventDefault();
        const button = form.querySelector('button[type=submit]');
        button.disabled = true;
        try {
            if (demo()) {
                const u = AppState.currentUser, email = u.email.toLowerCase();
                const study = demoDetails('existing');
                if (!study) throw Error('Check your age and education level.');
                const account = getAccountsDB()[email];
                if (account) saveAccountToDB(email,{...account,study});
                u.study = study;
                localStorage.setItem('prepsmart_dt_user',JSON.stringify(u));
                navigateTo('dashboard');
            } else {
                await window.PrepServerAuth.completeStudies($('existing-age').valueAsNumber,$('existing-education').value);
            }
        } catch (error) { $('ps-study-error').textContent = error.message; }
        finally { button.disabled = false; }
    });
    window.PrepStudy = {paused,demoDetails, limited, blocked, educationLabel:level => labels.get(level) || ''};
})();
