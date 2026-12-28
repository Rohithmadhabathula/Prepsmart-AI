/* Real-time live Job & Internship Matcher overriding static mock listings in app.js. */
(() => {
    'use strict';

    const $ = id => document.getElementById(id);
    let liveFetchController = null;
    let lastPortalLinks = {};
    let lastSources = [];
    let lastSyncedAt = '';
    let searchDebounce = null;
    let hasFetchedOnce = false;

    function collectCandidateSkills() {
        const exec = AppState.currentUserData?.executiveResume || {};
        const facts=window.PrepResume?.candidateFacts?.();
        return [...new Set([
            ...String(facts?.skills || $('rm-skills')?.value || '').split(/[,\n;|]+/),
            ...Object.values(exec.skills || {}).flatMap(v => typeof v === 'string' ? v.split(/[,\n;|]+/) : [])
        ].map(s=>s.trim()).filter(s=>s && s.length<=80))].slice(0,80);
    }

    const clean = v => typeof v === 'string' ? v.trim() : '';
    const safeURL = v => {try {const u=new URL(v);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch(_){return '';}};
    function formatEntries(value, keys) {
        return Array.isArray(value) ? value.map(v=>typeof v==='string'?v:keys.map(k=>clean(v?.[k])).filter(Boolean).join(' — ')).filter(Boolean).join('; ') : clean(value);
    }
    function coverLetter(job) {
        const v=k=>clean($('af-'+k)?.value);
        const details=[];
        if(v('education'))details.push('My education: '+v('education')+'.');
        if(v('exp'))details.push('My experience: '+v('exp')+'.');
        if(v('skills'))details.push('Relevant skills I can offer: '+v('skills')+'.');
        const body=['Dear Hiring Team'+(clean(job.company)?' at '+job.company:'')+',',
            'I am writing to express my interest in the '+job.title+' opportunity.',
            ...details,'I would welcome the opportunity to discuss how my background fits the role.',
            'Sincerely,',v('name'),[v('email'),v('phone')].filter(Boolean).join(' | ')].filter(Boolean).join('\n\n');
        $('af-coverletter').value=body;
        $('af-status').textContent='Draft based on the supplied fields. Review and edit before copying.';
    }

    function ensureBanner() {
        const grid = $('jobs-cards-container');
        if (!grid) return null;
        let banner = $('jobs-live-banner');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'jobs-live-banner';
            banner.className = 'glass-panel';
            banner.style.cssText = 'padding:12px 16px;margin-bottom:16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;font-size:0.86rem;border-color:rgba(34,211,238,0.28);';
            grid.parentNode.insertBefore(banner, grid);
        }
        return banner;
    }

    function renderBanner(statusText = '') {
        const banner = ensureBanner();
        if (!banner) return;
        banner.replaceChildren();

        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;';
        const badge = document.createElement('span');
        badge.className = 'ppt-ai-badge ' + (lastSources.length ? 'is-ready' : 'is-offline');
        badge.textContent = lastSources.length ? `Live Sync: ${lastSources.join(' · ')}` : 'Live Portal Status';
        const info = document.createElement('span');
        info.textContent = statusText || (lastSyncedAt ? `Updated ${new Date(lastSyncedAt).toLocaleTimeString()}` : 'Fetching live openings…');
        left.append(badge, info);

        const right = document.createElement('div');
        right.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
        for (const [portalName, href] of Object.entries(lastPortalLinks || {})) {
            if (typeof href !== 'string' || !href.startsWith('https://')) continue;
            const a = document.createElement('a');
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.className = 'btn btn-secondary btn-sm';
            a.style.cssText = 'padding:5px 10px;font-size:0.78rem;';
            a.textContent = `${portalName} Live ↗`;
            right.append(a);
        }
        banner.append(left, right);
    }

    function updateCounters(items) {
        const list = Array.isArray(items) ? items : [];
        const allEl = $('count-all-opps');
        const jobsEl = $('count-jobs-opps');
        const internEl = $('count-internships-opps');
        if (allEl) allEl.textContent = String(list.length);
        if (jobsEl) jobsEl.textContent = String(list.filter(x => x.type === 'job').length);
        if (internEl) internEl.textContent = String(list.filter(x => x.type === 'internship').length);
    }

    function safePortalBadge(job) {
        const iconMap = {
            LinkedIn: 'fa-brands fa-linkedin text-cyan',
            Naukri: 'fa-solid fa-building text-amber',
            Indeed: 'fa-solid fa-briefcase text-indigo'
        };
        return iconMap[job.portal] || 'fa-solid fa-globe text-emerald';
    }

    let liveFeedError = '';
    function renderLiveJobsList(filtered = null) {
        const container = $('jobs-cards-container');
        if (!container) return;
        container.replaceChildren();

        const source = filtered !== null ? filtered : (AppState.jobsList || []);
        if (!source.length) {
            const empty = document.createElement('div');
            empty.className = 'glass-panel';
            empty.style.cssText = 'grid-column:1/-1;text-align:center;padding:42px 24px;';
            const h4 = document.createElement('h4');
            h4.textContent = liveFeedError ? 'Live Job Feed Unavailable' : 'No Live Matching Postings Found';
            const p = document.createElement('p');
            p.style.cssText = 'font-size:0.9rem;opacity:0.85;margin:8px 0 14px;';
            p.textContent = liveFeedError ? liveFeedError + ' Retry the search or open a portal directly.' : (AppState.jobFilterPortal || 'all').toLowerCase() === 'naukri'
                ? 'No matching Naukri listings were returned. Try another search or open the Naukri portal directly.'
                : 'Try broader keywords, switch to All Portals, or open the live portal search links above.';
            const actions = document.createElement('div');
            actions.style.cssText = 'display:flex;justify-content:center;gap:10px;flex-wrap:wrap;';
            const resetBtn = document.createElement('button');
            resetBtn.className = 'btn btn-secondary btn-sm';
            resetBtn.textContent = 'Reset All Filters';
            resetBtn.onclick = () => clearJobSearch();
            actions.append(resetBtn);
            if (lastPortalLinks?.Naukri) {
                const nk = document.createElement('a');
                nk.href = lastPortalLinks.Naukri;
                nk.target = '_blank';
                nk.rel = 'noopener noreferrer';
                nk.className = 'btn btn-primary btn-sm';
                nk.textContent = 'Open Naukri Live ↗';
                actions.append(nk);
            }
            empty.append(h4, p, actions);
            container.append(empty);
            return;
        }

        for (const job of source) {
            const isInternship = job.type === 'internship';
            const card = document.createElement('div');
            card.className = `job-card glass-panel ${isInternship ? 'internship-highlight-card' : ''}`;

            const bodyWrap = document.createElement('div');
            const top = document.createElement('div');
            top.className = 'job-top';

            const roleInfo = document.createElement('div');
            roleInfo.className = 'job-role-info';

            const badgeRow = document.createElement('div');
            badgeRow.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:5px;flex-wrap:wrap;';
            const typeBadge = document.createElement('span');
            typeBadge.className = isInternship ? 'badge-internship' : 'badge-fulltime';
            typeBadge.textContent = isInternship ? 'Internship' : 'Full-Time';
            const liveBadge = document.createElement('span');
            liveBadge.className = 'ppt-ai-badge is-ready';
            liveBadge.style.cssText = 'font-size:10px;padding:2px 7px;';
            liveBadge.textContent = `LIVE · ${job.postedAt || 'Recent'}`;
            badgeRow.append(typeBadge, liveBadge);

            const titleEl = document.createElement('h4');
            titleEl.textContent = job.title;

            const compEl = document.createElement('div');
            compEl.className = 'job-company';
            const ico = document.createElement('i');
            ico.className = safePortalBadge(job);
            compEl.append(ico, document.createTextNode(` ${job.company} • ${job.location}`));

            roleInfo.append(badgeRow, titleEl, compEl);

            const matchSpan = document.createElement('span');
            matchSpan.className = 'match-badge bg-emerald-subtle text-emerald';
            matchSpan.textContent = Number.isFinite(job.matchScore) ? `${job.matchScore}% Skill overlap` : 'Match not assessed';

            top.append(roleInfo, matchSpan);

            const metaRow = document.createElement('div');
            metaRow.className = 'job-meta-row';
            const salSpan = document.createElement('span');
            if (isInternship) salSpan.className = 'stipend-pill';
            salSpan.textContent = job.salary || 'Compensation on portal';
            const expSpan = document.createElement('span');
            expSpan.textContent = job.exp || '';
            metaRow.append(salSpan, expSpan);

            const skillsWrap = document.createElement('div');
            skillsWrap.className = 'job-skills-wrap';
            for (const s of (job.skills || [])) {
                const sp = document.createElement('span');
                sp.className = 'skill-tag matched';
                sp.textContent = '✓ ' + s;
                skillsWrap.append(sp);
            }
            for (const m of (job.missing || [])) {
                const sp = document.createElement('span');
                sp.className = 'skill-tag';
                sp.textContent = m;
                skillsWrap.append(sp);
            }

            bodyWrap.append(top, metaRow, skillsWrap);

            const footer = document.createElement('div');
            footer.className = 'job-footer-actions';
            footer.style.cssText = 'gap:8px;flex-wrap:wrap;';
            const portalTag = document.createElement('span');
            portalTag.className = 'portal-tag text-muted';
            portalTag.textContent = `Source: ${job.portal}`;

            const btnGroup = document.createElement('div');
            btnGroup.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
            if (safeURL(job.url)) {
                const applyLink = document.createElement('a');
                applyLink.href = safeURL(job.url);
                applyLink.target = '_blank';
                applyLink.rel = 'noopener noreferrer';
                applyLink.className = 'btn btn-secondary btn-sm';
                applyLink.textContent = `Apply on ${job.portal} ↗`;
                btnGroup.append(applyLink);
            }
            const autoBtn = document.createElement('button');
            autoBtn.type = 'button';
            autoBtn.className = 'btn btn-primary btn-sm btn-glow';
            autoBtn.textContent = 'Prepare Cover Letter';
            autoBtn.onclick = () => openAutoFillModal(job.id);
            const tailor=document.createElement('button');
            tailor.type='button';tailor.className='btn btn-secondary btn-sm';tailor.textContent='Analyze & Tailor Resume';
            tailor.onclick=()=>window.PrepResume?.tailorJob(job);
            btnGroup.append(autoBtn,tailor);

            footer.append(portalTag, btnGroup);
            card.append(bodyWrap, footer);
            container.append(card);
        }
    }

    function applyLocalFilters() {
        const searchInput = $('job-search-input');
        const clearBtn = $('btn-clear-search');
        const q = (searchInput?.value || '').toLowerCase().trim();
        if (clearBtn) clearBtn.style.display = q ? 'inline-flex' : 'none';

        const portal = AppState.jobFilterPortal || 'all';
        const oppType = AppState.jobFilterType || 'all';
        const all = Array.isArray(AppState.jobsList) ? AppState.jobsList : [];
        updateCounters(all);

        const filtered = all.filter(j => {
            const p = String(j.portal || '').toLowerCase();
            const matchesPortal = portal === 'all' || p === portal.toLowerCase();
            const matchesType = oppType === 'all' || j.type === oppType;
            const haystack = [j.title,j.company,j.location,j.portal,...(j.skills || [])].join(' ').toLowerCase();
            const matchesQuery = !q || q.split(/\s+/).every(word => haystack.includes(word));
            return matchesPortal && matchesType && matchesQuery;
        });

        renderLiveJobsList(filtered);
    }

    async function fetchLiveJobs(silent = false) {
        if (liveFetchController) {
            try { liveFetchController.abort(); } catch (e) { }
        }
        liveFetchController = typeof AbortController === 'function' ? new AbortController() : null;

        const thisRequest = liveFetchController;
        let timedOut = false;
        const timeout = setTimeout(() => { timedOut = true; thisRequest?.abort(); }, 45000);
        const q = ($('job-search-input')?.value || '').trim();
        const portal = AppState.jobFilterPortal || 'all';
        const oppType = AppState.jobFilterType || 'all';
        const loc = AppState.currentUserData?.executiveResume?.location || 'India';
        const jobKeys = window.PrepAIConfig?.getJobKeys?.() || {};

        if (!silent) {
            renderBanner('Querying live job & internship feeds…');
            const c = $('jobs-cards-container');
            if (c && !hasFetchedOnce) {
                const msg = document.createElement('div');
                msg.className = 'glass-panel';
                msg.style.cssText = 'grid-column:1/-1;text-align:center;padding:36px;';
                msg.textContent = 'Syncing real-time openings from LinkedIn, The Muse, Remotive, Arbeitnow & configured portals…';
                c.replaceChildren(msg);
            }
        }

        try {
            const res = await fetch('/api/jobs/live', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: thisRequest?.signal,
                body: JSON.stringify({
                    query: q || 'software engineer',
                    location: loc,
                    portal,
                    opp_type: oppType,
                    skills: collectCandidateSkills(),
                    jsearch_key: jobKeys.jsearch_key || undefined,
                    adzuna_app_id: jobKeys.adzuna_app_id || undefined,
                    adzuna_app_key: jobKeys.adzuna_app_key || undefined
                })
            });
            const data = await res.json();
            if (thisRequest !== liveFetchController) return;
            if (!res.ok) throw Error(data.error || 'Live portal sync failed');

            if (!Array.isArray(data.jobs)) throw Error('Job service returned an invalid listings response.');
            liveFeedError = '';
            hasFetchedOnce = true;
            AppState.jobsList = data.jobs.filter(j => j && typeof j === 'object' && typeof j.title === 'string');
            lastSources = Array.isArray(data.sources) ? data.sources : [];
            lastPortalLinks = data.portalLinks || {};
            lastSyncedAt = data.syncedAt || '';

            renderBanner(
                AppState.jobsList.length
                    ? `${AppState.jobsList.length} live opportunities synced (${new Date(lastSyncedAt || Date.now()).toLocaleTimeString()})`
                    : 'No live listings returned from reachable feeds right now; open live portal search links →'
            );
            applyLocalFilters();
            if (!silent && typeof showToast === 'function' && AppState.jobsList.length) {
                showToast(`Synced ${AppState.jobsList.length} live postings!`, 'success');
            }
        } catch (err) {
            if (thisRequest !== liveFetchController || (err?.name === 'AbortError' && !timedOut)) return;
            liveFeedError = timedOut ? 'Live job search timed out.' : (err instanceof TypeError ? 'Job service could not be reached.' : err.message);
            renderBanner('Live feed error: ' + liveFeedError + (AppState.jobsList?.length ? ' Showing previously retrieved listings.' : ''));
            applyLocalFilters();
            if (!silent && typeof showToast === 'function') {
                showToast('Could not reach live job portals right now.', 'warn');
            }
        } finally {
            clearTimeout(timeout);
        }
    }

    let accountGeneration=0;
    function clearAccount(){
        accountGeneration++;liveFetchController?.abort();liveFetchController=null;clearTimeout(searchDebounce);
        hasFetchedOnce=false;lastPortalLinks={};lastSources=[];lastSyncedAt='';liveFeedError='';
        AppState.jobsList=[];AppState.selectedJobForAutoFill=null;
        for(const k of ['name','email','phone','location','linkedin','github','education','exp','skills','coverletter'])if($('af-'+k))$('af-'+k).value='';
        if($('af-submit'))$('af-submit').disabled=false;
        if($('af-status'))$('af-status').replaceChildren();
        closeAutoFillModal();
        $('jobs-cards-container')?.replaceChildren();$('jobs-live-banner')?.replaceChildren();updateCounters([]);
    }
    function liveOpenAutoFill(jobId) {
        const job=(AppState.jobsList||[]).find(j=>j.id===jobId);if(!job)return;
        AppState.selectedJobForAutoFill=job;accountGeneration++;
        const active=AppState.currentUserData||{},exec=active.executiveResume||{},facts=window.PrepResume?.candidateFacts?.();
        const resume=k=>clean(facts?.[k]||$('rm-'+k)?.value);
        const links=[...(facts?.links||[]),...clean($('rm-links')?.value).split(/[\s,|;]+/)].filter(Boolean);
        const values={
            name:resume('name')||clean(active.name)||clean(AppState.currentUser?.name),
            email:resume('email')||clean(active.email)||clean(AppState.currentUser?.email),
            phone:resume('phone')||clean(exec.phone),location:resume('location')||clean(exec.location),
            linkedin:links.find(u=>/^(https?:\/\/)?(?:www\.)?linkedin\.com\//i.test(u))||clean(exec.linkedinUrl),
            github:links.find(u=>/^(https?:\/\/)?(?:www\.)?github\.com\//i.test(u))||clean(exec.githubUrl),
            education:resume('education')||formatEntries(exec.education,['degree','institution','year','gpa']),
            exp:resume('experience')||formatEntries(exec.experience,['role','title','company','period','duration']),
            skills:collectCandidateSkills().join(', ')
        };
        for(const [k,v] of Object.entries(values))if($('af-'+k))$('af-'+k).value=v;
        $('autofill-job-title').textContent=job.title+' - '+job.company;
        $('autofill-company-name').textContent=job.company||'Selected company';
        $('autofill-portal-name').textContent=job.portal||'job portal';
        $('af-submit').disabled=false;coverLetter(job);$('autofill-modal').style.display='flex';
    }
    async function liveSubmitApplication() {
        const job=AppState.selectedJobForAutoFill;
        const letter=clean($('af-coverletter')?.value); if(!job||!letter)return;
        const generation=accountGeneration, href=safeURL(job.url), status=$('af-status');
        $('af-submit').disabled=true;
        try {
            if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
            await navigator.clipboard.writeText(letter);
            if(generation!==accountGeneration)return;
            status.textContent='Cover letter copied. No application has been submitted.';
            window.PrepProgress?.add(window.PrepProgress?.owner(),'application',{detail:'Cover letter copied: '+job.title+' — '+job.company});
            if(href){
                // Keep a real, user-activated link when the browser blocks an asynchronous popup.
                const link=document.createElement('a');link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=' Open job listing';status.append(link);
                window.open(href,'_blank','noopener,noreferrer');
            }
            if(typeof showToast==='function')showToast('Cover letter copied. Submit your application on the job portal.','success');
        }catch(_){
            if(generation!==accountGeneration)return;
            status.textContent='Could not copy to the clipboard. Select and copy the letter manually.';
            if(href){const link=document.createElement('a');link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=' Open job listing';status.append(link);}
            if(typeof showToast==='function')showToast('Clipboard unavailable. Copy the letter manually.','warn');
        }finally{if(generation===accountGeneration)$('af-submit').disabled=false;}
    }

    // Override static mock job functions cleanly
    loadInitialJobsData = () => {
        if (!hasFetchedOnce) fetchLiveJobs(true);
    };
    renderJobsList = renderLiveJobsList;
    filterJobsList = () => {
        applyLocalFilters();
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
            if (AppState.currentView === 'jobs') fetchLiveJobs(true);
        }, 700);
    };
    filterByPortal = (portal, el) => {
        document.querySelectorAll('.portal-pill').forEach(p => p.classList.remove('active'));
        el?.classList.add('active');
        AppState.jobFilterPortal = portal;
        fetchLiveJobs(false);
    };
    filterByOpportunityType = (type, el) => {
        document.querySelectorAll('.type-pill').forEach(p => p.classList.remove('active'));
        el?.classList.add('active');
        AppState.jobFilterType = type;
        fetchLiveJobs(false);
    };
    clearJobSearch = () => {
        if ($('job-search-input')) $('job-search-input').value = '';
        if ($('btn-clear-search')) $('btn-clear-search').style.display = 'none';
        AppState.jobFilterPortal = 'all';
        AppState.jobFilterType = 'all';
        document.querySelectorAll('.portal-pill').forEach((p, idx) => p.classList.toggle('active', idx === 0));
        document.querySelectorAll('.type-pill').forEach((p, idx) => p.classList.toggle('active', idx === 0));
        fetchLiveJobs(false);
    };
    refreshJobMatches = (silent = false) => {
        AppState.jobRefreshCountdown = 60;
        if ($('refresh-timer-countdown')) $('refresh-timer-countdown').textContent = '60s';
        return fetchLiveJobs(silent);
    };
    window.PrepJobs={clearAccount};
    generateTailoredCoverLetter=coverLetter;
    regenerateCoverLetter=()=>{if(AppState.selectedJobForAutoFill)coverLetter(AppState.selectedJobForAutoFill);};
    openAutoFillModal = liveOpenAutoFill;
    submitAutoFilledApplication = liveSubmitApplication;

    const oldNavJobs = navigateTo;
    navigateTo = function (id) {
        const r = oldNavJobs.apply(this, arguments);
        if (id === 'jobs') fetchLiveJobs(!hasFetchedOnce);
        return r;
    };
})();
