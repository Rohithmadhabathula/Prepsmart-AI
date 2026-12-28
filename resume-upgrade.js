/* Isolated ATS resume maker. Handles form creation, file conversion, inline editing, AI polish, and PDF/print export. */
(() => {
    'use strict';

    const $ = id => document.getElementById(id);
    const fields = ['name', 'email', 'phone', 'location', 'links', 'role', 'summary', 'education', 'skills', 'experience', 'projects', 'certifications', 'achievements', 'activities', 'languages', 'source', 'job', 'instruction'];
    const sections = {
        summary: 'Summary',
        education: 'Education',
        skills: 'Skills',
        experience: 'Experience',
        projects: 'Projects',
        certifications: 'Certifications',
        achievements: 'Achievements',
        activities: 'Activities',
        languages: 'Languages'
    };
    const headings = {
        summary: 'Summary', 'professional summary': 'Summary', 'executive summary': 'Summary', 'career objective': 'Summary', objective: 'Summary', profile: 'Summary', 'profile summary': 'Summary', 'career summary': 'Summary', 'about me': 'Summary',
        education: 'Education', 'academic background': 'Education', 'academic qualifications': 'Education', 'educational qualifications': 'Education', 'education & qualifications': 'Education', qualifications: 'Education', academics: 'Education',
        skills: 'Skills', 'technical skills': 'Skills', 'core competencies': 'Skills', 'core skills': 'Skills', 'key skills': 'Skills', 'skills & tools': 'Skills', 'technologies': 'Skills', 'tech stack': 'Skills',
        experience: 'Experience', 'work experience': 'Experience', 'professional experience': 'Experience', 'employment history': 'Experience', 'experience & internships': 'Experience', internships: 'Experience', internship: 'Experience', 'work history': 'Experience',
        projects: 'Projects', 'academic projects': 'Projects', 'technical projects': 'Projects', 'key projects': 'Projects', 'personal projects': 'Projects', 'projects undertaken': 'Projects',
        certifications: 'Certifications', certificates: 'Certifications', 'certifications & licenses': 'Certifications', 'courses & certifications': 'Certifications', courses: 'Certifications', licenses: 'Certifications',
        achievements: 'Achievements', awards: 'Achievements', 'honors and awards': 'Achievements', 'honors & awards': 'Achievements', 'awards & achievements': 'Achievements', honors: 'Achievements',
        activities: 'Activities', 'volunteer experience': 'Activities', 'extracurricular activities': 'Activities', 'extra-curricular activities': 'Activities', volunteering: 'Activities', leadership: 'Activities',
        languages: 'Languages', 'other information': 'Other Information', interests: 'Other Information'
    };

    let owner = null, rows = [], pending = [], generation = 0, busy = false, aiAccepted = 0, progressDraft = null;
    const val = id => ($('rm-' + id)?.value || '').trim();
    const status = s => { if ($('rm-status')) $('rm-status').textContent = s; };
    const identity = () => (typeof AppState !== 'undefined' && (AppState.currentUser?.id ? 'server:'+AppState.currentUser.id : AppState.currentUser?.email) || '').toLowerCase();

    function clear() {
        resetTailor(true);
        generation++;
        busy = false;
        rows = [];
        pending = [];
        aiAccepted = 0;
        for (const k of fields) { if ($('rm-' + k)) $('rm-' + k).value = ''; }
        if ($('rm-file')) $('rm-file').value = '';
        if ($('rm-mode')) $('rm-mode').value = 'create';
        if ($('rm-ai')) $('rm-ai').checked = false;
        if ($('rm-review')) $('rm-review').hidden = true;
        if ($('rm-proposals')) $('rm-proposals').hidden = true;
        $('rm-applied-changes')?.replaceChildren();
        if ($('rm-applied-changes')) $('rm-applied-changes').hidden=true;
        if ($('rm-job-source')) $('rm-job-source').textContent='';
        $('rm-paper')?.replaceChildren();
        $('rm-diff')?.replaceChildren();
        if ($('rm-file-status')) $('rm-file-status').textContent = '';
        if ($('rm-export-status')) $('rm-export-status').textContent = '';
        status('');
        contactError();
        toggle();
        setBusy(false);
    }

    window.rmAccountChanged = function () {
        const id = identity();
        if (id !== owner) {
            owner = id;
            progressDraft = null;
            clear();
        } else if (rows.length) {
            metrics();
        }
    };

    function toggle() {
        const upload = val('mode') === 'upload';
        if ($('rm-create')) $('rm-create').hidden = upload;
        if ($('rm-upload')) $('rm-upload').hidden = !upload;
    }

    function setBusy(b) {
        busy = b;
        for (const id of ['generate', 'revise', 'file', 'print', 'pdf', 'gen-summary', 'gen-job']) {
            if ($('rm-' + id)) $('rm-' + id).disabled = b;
        }
    }

    function row(kind, text) {
        return { kind, text: text.replace(/[\r\n\0]+/g, ' ').trim() };
    }

    function wrapChunks(str, maxLen = 1400) {
        const clean = str.replace(/[\r\n\0]+/g, ' ').replace(/\u00a0/g, ' ').trim();
        if (!clean) return [];
        if (clean.length <= maxLen) return [clean];
        const out = [];
        let rest = clean;
        while (rest.length > maxLen) {
            let cut = rest.lastIndexOf('. ', maxLen);
            if (cut < maxLen * 0.4) cut = rest.lastIndexOf(' ', maxLen);
            if (cut < maxLen * 0.3) cut = maxLen;
            else cut += 1;
            out.push(rest.slice(0, cut).trim());
            rest = rest.slice(cut).trim();
        }
        if (rest) out.push(rest);
        return out;
    }

    function lines(t) {
        return String(t || '').split(/\r?\n/).map(s => s.replace(/\u00a0/g, ' ').trim()).filter(Boolean);
    }

    function content(s) {
        const isBullet = /^[-•▪◦●*➢➤]\s*/.test(s);
        const body = isBullet ? s.replace(/^[-•▪◦●*➢➤]\s*/, '') : s;
        return wrapChunks(body).map(chunk => row(isBullet ? 'bullet' : 'text', chunk));
    }

    function contactError(message='') {
        const e=$('rm-contact-error');if(e){e.hidden=!message;e.textContent=message;}
        for(const k of ['email','phone'])$('rm-'+k)?.setAttribute('aria-invalid',message?'true':'false');
        if(message)$('rm-email')?.focus();
    }
    function formRows() {
        contactError();
        if (!val('name') || !val('education') || !val('skills')) {
            throw Error('Enter your name, education and skills.');
        }
        if (!val('email') && !val('phone')) {
            contactError('Provide at least one contact method (email or phone).');
            throw Error('Provide at least one contact method (email or phone).');
        }
        if (val('email') && $('rm-email') && !$('rm-email').validity.valid) {
            contactError('Enter a valid email address.');
            throw Error('Enter a valid email address.');
        }
        const result = [row('name', val('name').slice(0, 150))];
        const contact = ['email', 'phone', 'location'].map(val).filter(Boolean).join(' | ');
        if (contact) result.push(row('contact', contact.slice(0, 1400)));
        for (const s of lines(val('links'))) {
            for (const c of wrapChunks(s)) result.push(row('contact', c));
        }
        if (val('role')) result.push(row('text', val('role').slice(0, 300)));
        for (const [key, label] of Object.entries(sections)) {
            const data = lines(val(key));
            if (data.length) {
                result.push(row('heading', label));
                for (const item of data) result.push(...content(item));
            }
        }
        return result.slice(0, 250);
    }

    function uploadRows(text) {
        const data = lines(text);
        if (!data.length) throw Error('Upload or paste resume text first.');
        let foundName = false, inSection = false;
        const result = [];
        for (const rawLine of data) {
            const normHeading = rawLine.toLowerCase().replace(/^[^a-z]+|[:\-–—\s]+$/g, '').trim();
            const h = headings[normHeading] || headings[rawLine.toLowerCase().replace(/:$/, '').trim()];
            if (h) {
                result.push(row('heading', h));
                inSection = true;
                continue;
            }
            const hasContact = /[^\s@]+@[^\s@]+\.[^\s@]+|https?:|www\.|linkedin\.com|github\.com|\+?\d[\d .()-]{7,}\d/i.test(rawLine);
            if (!inSection && !foundName && !/^(resume|curriculum vitae|cv)$/i.test(rawLine)) {
                // Split mixed header lines like "John Doe | john@example.com | +91..."
                if (hasContact && /[|•/–—]/.test(rawLine)) {
                    const parts = rawLine.split(/\s*[|•–—]\s*/).map(p => p.trim()).filter(Boolean);
                    const namePart = parts.shift();
                    if (namePart && !/@|https?:|\d{5}/.test(namePart)) {
                        result.push(row('name', namePart.slice(0, 150)));
                        foundName = true;
                        if (parts.length) result.push(row('contact', parts.join(' | ').slice(0, 1400)));
                        continue;
                    }
                }
                if (!hasContact && rawLine.length <= 150) {
                    result.push(row('name', rawLine));
                    foundName = true;
                    continue;
                }
            }
            if (!inSection && hasContact) {
                for (const c of wrapChunks(rawLine)) result.push(row('contact', c));
                continue;
            }
            result.push(...content(rawLine));
        }
        return result.slice(0, 250);
    }

    function valid(rs) {
        return rs.length > 0 && rs.length <= 250
            && rs.every(r => r.text.length > 0 && r.text.length <= 1500 && !/[\r\n\0]/.test(r.text))
            && rs.reduce((n, r) => n + r.text.length, 0) <= 30000;
    }

    function words(t) {
        return t.toLowerCase().match(/[a-z][a-z0-9+#.\-]*/g) || [];
    }

    const stop = new Set('the and for with from this that will your you are our have has can not but all any into about their they them who what when where how work role job skills experience years knowledge ability strong using use must should required preferred'.split(' '));

    function assess(rs, job) {
        const text = rs.map(r => r.text).join('\n');
        const h = new Set(rs.filter(r => r.kind === 'heading').map(r => r.text));
        const checks = [
            ['Name is identifiable', rs.some(r => r.kind === 'name')],
            ['Email or phone is present', /[^\s@]+@[^\s@]+\.[^\s@]+|\+?\d[\d ()-]{7,}\d/.test(text)],
            ['Education heading', h.has('Education')],
            ['Skills heading', h.has('Skills')],
            ['Experience or Projects heading', h.has('Experience') || h.has('Projects')],
            ['Clear, reasonably short entries', rs.filter(r => ['text', 'bullet'].includes(r.kind)).every(r => r.text.length <= 350)],
            ['No empty sections', rs.every((r, i) => r.kind !== 'heading' || (i + 1 < rs.length && rs[i + 1].kind !== 'heading'))],
            ['No duplicate content lines', new Set(rs.filter(r => r.kind === 'text' || r.kind === 'bullet').map(r => r.text.toLowerCase())).size === rs.filter(r => r.kind === 'text' || r.kind === 'bullet').length],
            ['Single-column, selectable-text layout', true]
        ];
        const phrases = ['results-driven', 'detail-oriented', 'dynamic professional', 'proven track record', 'synergy', 'leveraged cutting-edge', 'delve into', 'passionate about excellence', 'exceptional interpersonal skills', 'highly motivated'];
        const flags = phrases.filter(x => text.toLowerCase().includes(x));
        const jobTerms = [...new Set(words(job).filter(w => w.length >= 3 && !stop.has(w)))].slice(0, 100);
        const all = new Set(words(text));
        const missing = jobTerms.filter(w => !all.has(w));
        return {
            checks,
            score: Math.round(checks.filter(x => x[1]).length / checks.length * 100),
            flags,
            coverage: jobTerms.length ? Math.round((jobTerms.length - missing.length) / jobTerms.length * 100) : null,
            missing
        };
    }

    function metrics() {
        if (!rows.length) return;
        const a = assess(rows, val('job'));
        if (progressDraft) window.PrepProgress?.score(identity(), progressDraft, a.score);
        if ($('rm-ats')) $('rm-ats').textContent = a.score + '/100';
        if ($('rm-tone')) $('rm-tone').textContent = a.flags.length + ' flags';
        if ($('rm-coverage')) $('rm-coverage').textContent = a.coverage === null ? 'Not set' : a.coverage + '%';

        const box = $('rm-checks');
        if (box) {
            box.replaceChildren();
            const ul = document.createElement('ul');
            for (const [label, ok] of a.checks) {
                const li = document.createElement('li');
                li.textContent = (ok ? '✓ ' : 'Review: ') + label;
                ul.append(li);
            }
            box.append(ul);

            const p1 = document.createElement('p');
            p1.textContent = (a.flags.length ? 'Generic phrases to review: ' + a.flags.join(', ') + '. ' : 'No listed generic buzzword flags found. ')
                + 'Checks structure and readability; ' + aiAccepted + ' AI line edit(s) accepted in this draft.';
            box.append(p1);

            if (a.coverage !== null) {
                const p2 = document.createElement('p');
                p2.textContent = 'Job keyword overlap: ' + (a.missing.length ? 'Missing terms to review (add only if true): ' + a.missing.slice(0, 18).join(', ') : 'All sampled terms matched.');
                box.append(p2);
            }
        }
        for (const id of ['dd-stat-ats', 'metric-ats']) { if ($(id)) $(id).textContent = a.score + '/100'; }
        if ($('metric-ats-sub')) $('metric-ats-sub').textContent = 'Resume structure & wording check';
    }

    function draw() {
        const paper = $('rm-paper');
        if (!paper) return;
        paper.replaceChildren();
        rows.forEach((r, i) => {
            const el = document.createElement(r.kind === 'name' ? 'h1' : r.kind === 'heading' ? 'h2' : 'p');
            if (r.kind === 'bullet') el.className = 'rm-bullet';
            el.textContent = r.text;
            if (r.kind !== 'heading') {
                el.contentEditable = 'true';
                el.setAttribute('aria-label', 'Edit resume line ' + (i + 1));
                el.addEventListener('paste', e => {
                    const clip = e.clipboardData?.getData('text/plain');
                    if (clip !== undefined) {
                        e.preventDefault();
                        const cleanClip = clip.replace(/[\r\n]+/g, ' ');
                        document.execCommand?.('insertText', false, cleanClip);
                    }
                });
                el.addEventListener('keydown', e => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        el.blur();
                    }
                });
                el.addEventListener('input', () => {
                    rows[i].text = el.textContent.replace(/[\r\n\0]+/g, ' ').trim();
                    cancelProposals();
                    resetTailor(false);
                    metrics();
                });
                el.addEventListener('blur', () => {
                    if (!rows[i].text && rows.length > 1) {
                        rows.splice(i, 1);
                        draw();
                        return;
                    }
                    el.textContent = rows[i].text;
                });
            }
            paper.append(el);
        });
        if ($('rm-review')) $('rm-review').hidden = false;
        metrics();
    }

    function cancelProposals() {
        pending = [];
        if ($('rm-proposals')) $('rm-proposals').hidden = true;
        $('rm-diff')?.replaceChildren();
    }

    async function resumeRequest(url, options, read) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45000);
        try {
            const res = await fetch(url, { ...options, signal: controller.signal });
            return await read(res);
        } catch (e) {
            if (controller.signal.aborted) throw Error('Resume request timed out. Please retry; your draft is unchanged.');
            if (e instanceof TypeError) throw Error('Resume service could not be reached. Check the connection and deployment.');
            throw e;
        } finally { clearTimeout(timer); }
    }

    async function json(url, options) {
        return resumeRequest(url, options, async res => {
            let data;
            try { data = await res.json(); } catch (e) { throw Error('Resume API returned an invalid response (HTTP ' + res.status + ').'); }
            if (!res.ok) throw Error(data.error || 'Request failed');
            return data;
        });
    }

    async function suggest(instruction) {
        if (busy || !rows.length) return;
        rows = rows.filter(r => r.text.trim());
        const snapshot = JSON.stringify(rows);
        if (!valid(rows)) {
            status('Resume exceeds 250 lines or 30,000 characters; shorten entries before requesting AI edits.');
            return;
        }
        const token = ++generation;
        cancelProposals();
        setBusy(true);
        status('Preparing AI wording suggestions…');
        try {
            const data = await json('/api/resume/revise', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rows, instruction, ai_config: window.PrepAIConfig?.get?.() })
            });
            if (token !== generation || snapshot !== JSON.stringify(rows)) return;
            if (!Array.isArray(data.edits)) throw Error('AI returned invalid resume suggestions. Your draft is unchanged.');
            pending = data.edits.filter(e => e && Number.isInteger(e.index) && e.index >= 0 && e.index < rows.length && typeof e.text === 'string' && e.text.trim() && e.text.trim() !== rows[e.index].text);
            if (!pending.length) {
                status('No wording changes suggested. Your draft already reads cleanly.');
                return;
            }
            const diff = $('rm-diff');
            diff.replaceChildren();
            for (const [i, e] of pending.entries()) {
                const label = document.createElement('label');
                const cb = document.createElement('input');
                const wrap = document.createElement('div');
                const oldEl = document.createElement('del');
                const nextEl = document.createElement('ins');
                cb.type = 'checkbox';
                cb.checked = true;
                cb.dataset.edit = String(i);
                oldEl.textContent = 'Before: ' + rows[e.index].text;
                nextEl.textContent = 'After: ' + (e.text || '(Remove line)');
                wrap.append(oldEl, nextEl);
                label.append(cb, wrap);
                diff.append(label);
            }
            $('rm-proposals').hidden = false;
            status('Review each proposed suggestion before accepting.');
        } catch (e) {
            if (token === generation) status(e.message + ' Your current draft is unchanged.');
        } finally {
            if (token === generation) setBusy(false);
        }
    }

    async function generate(e) {
        e.preventDefault();
        if (busy) return;
        const curId = identity();
        if (curId !== owner) {
            owner = curId;
            progressDraft = null;
            rows = [];
        }
        try {
            const next = val('mode') === 'upload' ? uploadRows(val('source')) : formRows();
            if (!valid(next)) throw Error('Resume exceeds 250 lines or 30,000 total characters.');
            rows = next;
            resetTailor(false);
            aiAccepted = 0;
            progressDraft = window.PrepProgress?.add(identity(), 'resume', { detail: val('mode') === 'upload' ? 'Converted resume' : 'New resume' });
            cancelProposals();
            draw();
            $('rm-applied-changes')?.replaceChildren(); if ($('rm-applied-changes')) $('rm-applied-changes').hidden=true;
            status('Draft generated cleanly. Review inline or export PDF.');
            if ($('rm-export-status')) $('rm-export-status').textContent = '';
            if ($('rm-ai')?.checked) await suggest('');
        } catch (err) {
            status(err.message);
        }
    }

    async function readFile() {
        if (busy) return;
        const f = $('rm-file')?.files[0];
        if (!f) return;
        const token = ++generation;
        const msg = $('rm-file-status');
        if (f.size > 10 * 1024 * 1024) {
            if (msg) msg.textContent = 'Choose a file smaller than 10 MB.';
            return;
        }
        setBusy(true);
        if (msg) msg.textContent = 'Extracting text…';
        try {
            const body = new FormData();
            body.append('file', f);
            const result = await json('/api/resume/extract', { method: 'POST', body });
            if (token === generation) {
                $('rm-source').value = result.text;
                if (msg) msg.textContent = 'Extracted from ' + f.name + '. Review ordering and click Generate.';
            }
        } catch (e) {
            if (token === generation && msg) msg.textContent = e.message;
        } finally {
            if (token === generation) setBusy(false);
        }
    }

    function accept() {
        resetTailor(false);
        if (!pending.length) return;
        const selected = new Set([...$('rm-diff').querySelectorAll('input:checked')].map(x => Number(x.dataset.edit)));
        const edits = new Map(pending.filter((_, i) => selected.has(i)).map(e => [e.index, e.text.trim()]));
        const updated = rows.flatMap((r, i) => !edits.has(i) ? [r] : (edits.get(i) ? [{ ...r, text: edits.get(i) }] : []));
        if (!valid(updated)) {
            status('Proposed changes exceed supported line or character limits.');
            return;
        }
        const audit = $('rm-applied-changes');
        if (audit && edits.size) {
            if (audit.hidden) { const heading=document.createElement('h4');heading.textContent='Applied changes';audit.append(heading); }
            for (const [index, value] of edits) { const line=document.createElement('p');line.textContent='Before: '+rows[index].text+'\nAfter: '+(value||'(Removed)');line.style.whiteSpace='pre-wrap';audit.append(line); }
            audit.hidden=false;
        }
        rows = updated;
        aiAccepted += edits.size;
        cancelProposals();
        draw();
        status(edits.size + ' change(s) applied. Review your updated resume.');
    }

    function exportReady() {
        rows = rows.filter(r => r.text.trim());
        if (!rows.length || !valid(rows)) throw Error('Generate a valid resume before exporting.');
        if (pending.length) throw Error('Accept or reject the proposed AI suggestions before exporting.');
    }

    function print() {
        try {
            exportReady();
            const w = window.open('', '_blank', 'width=850,height=900');
            if (!w) throw Error('Allow pop-ups to open the print preview.');
            w.opener = null;
            const d = w.document;
            d.title = 'Resume';
            const style = d.createElement('style');
            style.textContent = '@page{size:A4;margin:14mm}body{font:10.5pt/1.4 Arial,sans-serif;color:#111;margin:0}h1{font-size:20pt;margin:0 0 5pt}h2{font-size:11pt;border-bottom:1px solid #aaa;margin:10pt 0 4pt;break-after:avoid}p{margin:3pt 0;overflow-wrap:anywhere}.bullet{padding-left:12pt;text-indent:-12pt}';
            d.head.append(style);
            for (const r of rows) {
                const el = d.createElement(r.kind === 'name' ? 'h1' : r.kind === 'heading' ? 'h2' : 'p');
                el.textContent = (r.kind === 'bullet' ? '• ' : '') + r.text;
                if (r.kind === 'bullet') el.className = 'bullet';
                d.body.append(el);
            }
            w.focus();
            w.print();
            window.PrepProgress?.add(identity(), 'print', {});
        } catch (e) {
            if ($('rm-export-status')) $('rm-export-status').textContent = e.message;
        }
    }

    async function pdf() {
        try {
            exportReady();
            const token = generation;
            setBusy(true);
            if ($('rm-export-status')) $('rm-export-status').textContent = 'Creating selectable-text PDF…';
            try {
                const blob = await resumeRequest('/api/resume/pdf', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ rows })
                }, async res => {
                    if (!res.ok) {
                        const d = await res.json().catch(() => ({}));
                        throw Error(d.error || 'PDF could not be generated (HTTP ' + res.status + ').');
                    }
                    return res.blob();
                });
                if (token !== generation) return;
                if (!blob.type.includes('pdf')) throw Error('Server did not return a PDF.');
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = (rows.find(r => r.kind === 'name')?.text || 'Resume').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 100) + '_Resume.pdf';
                document.body.append(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
                if ($('rm-export-status')) $('rm-export-status').textContent = 'PDF downloaded! Check your Downloads folder.';
                window.PrepProgress?.add(identity(), 'pdf', {});
            } finally {
                if (token === generation) setBusy(false);
            }
        } catch (e) {
            if ($('rm-export-status')) $('rm-export-status').textContent = e.message;
        }
    }

    // Extractive, consent-based tailoring: only rearrange existing facts; never fabricate.
    let targetJob=null, tailorState=null, tailoredRows=null, tailorEpoch=0;
    const snapshot=rs=>rs.map(r=>({...r}));
    function resetTailor(clearJob=false){
        tailorState=null;tailoredRows=null;tailorEpoch++;
        for(const id of ['rm-tailor-results','rm-tailor-paper','rm-tailor-status'])$(id)?.replaceChildren();
        for(const id of ['rm-tailor-actions','rm-tailor-preview'])if($(id))$(id).hidden=true;
        if(clearJob){targetJob=null;if($('rm-tailoring'))$('rm-tailoring').hidden=true;if($('rm-tailor-confirm'))$('rm-tailor-confirm').checked=false;}
    }
    const tailorStatus=t=>{$('rm-tailor-status').textContent=t;};
    function tailorJob(job){
        if(window.PrepStudy?.blocked('resume'))return;
        window.rmAccountChanged();resetTailor(true);
        targetJob={title:String(job.title||''),company:String(job.company||''),missing:(job.missing||[]).filter(x=>typeof x==='string')};
        navigateTo('resume');
        $('rm-job').value=String(job.description||job.summary||'').slice(0,5000);
        $('rm-job-source').textContent=job.description&&!job.descriptionTruncated?'Job feed description. Verify it against the official listing.':'Job feed excerpt only. Replace it with the full official job description before confirming.';
        $('rm-tailor-role').textContent=targetJob.title+' — '+targetJob.company;
        $('rm-tailoring').hidden=false;
        $('rm-tailoring').scrollIntoView({block:'start',behavior:'smooth'});
        metrics();
    }
    function sectionBlocks(rs){
        const blocks=[];let current=null;
        for(const r of rs){if(r.kind==='heading'||!current){current={heading:r.kind==='heading'?r.text:'',rows:[]};blocks.push(current);}current.rows.push({...r});}return blocks;
    }
    function compareTailor(){
        resetTailor(false);
        if(!targetJob||!rows.length||!valid(rows)){tailorStatus('Generate a valid resume first, then return here.');return;}
        if(pending.length){tailorStatus('Accept or reject pending wording suggestions first.');return;}
        const jd=val('job');if(!jd||!$('rm-tailor-confirm').checked||$('rm-job-source').textContent.includes('AI-generated example')){tailorStatus('Paste and confirm the actual job description first.');return;}
        const original=snapshot(rows), all=new Set(words(original.map(r=>r.text).join(' '))), terms=new Set(words(jd).filter(w=>w.length>=2&&!stop.has(w)));
        const a=assess(original,jd), proposals=[];
        const blocks=sectionBlocks(original);
        const skills=blocks.find(b=>b.heading==='Skills');
        const matchCount=t=>words(t).filter(w=>terms.has(w)).length;
        if(skills){
            // Only reorder clearly comma/semicolon-delimited lists or individual skill rows.
            const next=skills.rows.slice(1).map(r=>{
                const parts=r.text.split(/[,;]+/).map(x=>x.trim());
                if(parts.length<2||parts.some(x=>!x||x.length>100||x.includes(':')))return {...r};
                const sorted=[...parts].sort((x,y)=>matchCount(y)-matchCount(x));
                return sorted.some((x,i)=>x!==parts[i])?{...r,text:sorted.join(', ')}:{...r};
            }).sort((x,y)=>matchCount(y.text)-matchCount(x.text));
            if(JSON.stringify(next)!==JSON.stringify(skills.rows.slice(1)))proposals.push({id:'skills',title:'Put job-relevant existing skills first',before:skills.rows.slice(1).map(r=>r.text).join(' | '),after:next.map(r=>r.text).join(' | '),apply:b=>{const x=b.find(x=>x.heading==='Skills');x.rows=[x.rows[0],...snapshot(next)];}});
        }
        const criteria=['Skills','Projects'];
        for(const name of criteria){
            const index=blocks.findIndex(b=>b.heading===name), first=blocks.findIndex(b=>b.heading&&!['Summary'].includes(b.heading));
            if(index>first&&first>=0&&blocks[index].rows.slice(1).some(r=>matchCount(r.text)>0))proposals.push({id:'section-'+name,title:'Move '+name+' closer to the top',before:'Current section position: '+(index+1),after:'Place relevant '+name.toLowerCase()+' before other detail sections; all entries retained.',apply:b=>{const from=b.findIndex(x=>x.heading===name);const to=b.findIndex(x=>x.heading&&!['Summary'].includes(x.heading));if(from>to)b.splice(to,0,b.splice(from,1)[0]);}});
        }
        const box=$('rm-tailor-results');
        const p=document.createElement('p');p.textContent='Keyword overlap estimate: '+(a.coverage===null?'not measurable':a.coverage+'%')+'. This is not an employer ATS score or hiring prediction.';box.append(p);
        const matched=[...terms].filter(x=>all.has(x)).slice(0,35);
        const gaps=targetJob.missing.filter(x=>!words(x).every(w=>all.has(w)));
        for(const t of ['Present keywords: '+(matched.join(', ')||'None detected'), 'Possible missing skills reported by the job feed: '+(gaps.join(', ')||'None reported'), 'Other missing JD words (review whether actually required): '+(a.missing.slice(0,30).join(', ')||'None detected'), 'Add missing skills only if you genuinely possess them. Otherwise, build those skills before claiming them.']){
            const line=document.createElement('p');line.textContent=t;box.append(line);
        }
        tailorState={owner:identity(),original,jd,proposals};
        for(const proposal of proposals){
            const label=document.createElement('label');label.style.display='block';
            const input=document.createElement('input');input.type='checkbox';input.value=proposal.id;label.append(input,document.createTextNode(' '+proposal.title));
            const desc=document.createElement('p');desc.textContent='Before: '+proposal.before+'\nAfter: '+proposal.after;desc.style.whiteSpace='pre-wrap';box.append(label,desc);
        }
        if(!proposals.length){tailorStatus('No safe automatic rearrangements found. Review the gaps, update only genuine facts in the original form if needed, or apply with your current resume.');return;}
        $('rm-tailor-actions').hidden=false;tailorStatus('Select the changes you permit. Your original remains unchanged.');
    }
    function approveTailor(){
        const t=tailorState;
        if(!t||identity()!==t.owner||JSON.stringify(rows)!==JSON.stringify(t.original)||t.jd!==val('job')||!$('rm-tailor-confirm').checked||pending.length){resetTailor(false);tailorStatus('The source changed. Compare again.');return;}
        const selected=new Set([...$('rm-tailor-results').querySelectorAll('input:checked')].map(x=>x.value));
        if(!selected.size){tailorStatus('Select at least one change, or keep the original.');return;}
        const b=sectionBlocks(t.original);t.proposals.filter(x=>selected.has(x.id)).forEach(x=>x.apply(b));
        tailoredRows=b.flatMap(x=>x.rows);tailorEpoch++;
        const paper=$('rm-tailor-paper');paper.replaceChildren();
        for(const r of tailoredRows){const el=document.createElement(r.kind==='name'?'h1':r.kind==='heading'?'h2':'p');el.textContent=(r.kind==='bullet'?'• ':'')+r.text;paper.append(el);}
        $('rm-tailor-preview').hidden=false;$('rm-tailor-actions').hidden=true;
        tailorStatus('Approved changes applied to a separate copy. Your original draft is unchanged.');
    }
    async function downloadTailor(){
        if(!tailoredRows||!valid(tailoredRows))return;
        const epoch=tailorEpoch, who=identity(), data=snapshot(tailoredRows);
        $('rm-tailor-pdf').disabled=true;tailorStatus('Creating tailored PDF…');
        try{
            const blob=await resumeRequest('/api/resume/pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:data})},async r=>{if(!r.ok)throw Error('PDF generation failed.');return r.blob();});
            if(epoch!==tailorEpoch||who!==identity())return;
            if(!blob.type.includes('pdf'))throw Error('Server did not return a PDF.');
            const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(data.find(r=>r.kind==='name')?.text||'Resume').replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,100)+'_Tailored_Resume.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
            tailorStatus('Tailored PDF downloaded. Original remains unchanged.');window.PrepProgress?.add(who,'pdf',{});
        }catch(e){if(epoch===tailorEpoch)tailorStatus(e.message);}
        finally{$('rm-tailor-pdf').disabled=false;}
    }
    function candidateFacts(){
        if(owner!==identity()||!rows.length)return null;
        const blocks=sectionBlocks(rows),get=heading=>blocks.find(b=>b.heading===heading)?.rows.slice(1).map(r=>r.text).join('; ')||'';
        const contact=rows.filter(r=>r.kind==='contact').map(r=>r.text).join(' | ');
        return {name:rows.find(r=>r.kind==='name')?.text||'',email:contact.match(/[^\s@|]+@[^\s@|]+\.[^\s@|]+/)?.[0]||'',
            phone:contact.match(/(?:^|\|\s*)(\+?\d[\d ()-]{7,}\d)(?=\s*(?:\||$))/)?.[1]||'',education:get('Education'),experience:get('Experience'),skills:get('Skills'),
            links:contact.match(/(?:https?:\/\/)?(?:www\.)?(?:linkedin|github)\.com\/[^\s,|;]+/gi)||[]};
    }
    window.PrepResume={tailorJob,candidateFacts};
    $('rm-tailor-analyze')?.addEventListener('click',compareTailor);
    $('rm-tailor-review-jd')?.addEventListener('click',()=>{$('rm-job')?.scrollIntoView({block:'center',behavior:'smooth'});$('rm-job')?.focus({preventScroll:true});});
    $('rm-tailor-approve')?.addEventListener('click',approveTailor);
    $('rm-tailor-reject')?.addEventListener('click',()=>{resetTailor(false);tailorStatus('Kept your original resume. No changes applied.');});
    $('rm-tailor-pdf')?.addEventListener('click',downloadTailor);
    $('rm-tailor-confirm')?.addEventListener('change',()=>resetTailor(false));
    $('rm-job')?.addEventListener('input',()=>{if(targetJob){$('rm-tailor-confirm').checked=false;resetTailor(false);}});
    for(const k of ['email','phone'])$('rm-'+k)?.addEventListener('input',()=>contactError());
    $('rm-mode')?.addEventListener('change', toggle);
    $('rm-form')?.addEventListener('submit', generate);
    $('rm-file')?.addEventListener('change', readFile);
    $('rm-job')?.addEventListener('input', metrics);
    async function draftField(kind) {
        if (busy) return;
        const role=val('role');
        if (!role) {status('Enter a target role first.');return;}
        const token=++generation, original=val(kind), currentOwner=identity();
        setBusy(true); status('Generating '+(kind==='summary'?'career objective':'example job description')+'…');
        try {
            const facts=Object.fromEntries(['education','skills','experience','projects','certifications'].map(k=>[k,val(k)]));
            const result=await json('/api/resume/draft-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role,kind,facts:kind==='summary'?facts:{},ai_config:window.PrepAIConfig?.get?.()})});
            if (token!==generation || identity()!==currentOwner || val('role')!==role || val(kind)!==original) return;
            $('rm-'+kind).value=result.text;
            if (kind==='job') { if(targetJob){$('rm-tailor-confirm').checked=false;resetTailor(false);} $('rm-job-source').textContent='AI-generated example, not a real vacancy. Use the actual job description for a reliable keyword comparison.';metrics(); }
            status('Draft ready. Review and correct before using.');
        } catch(e) {if(token===generation)status(e.message);}
        finally {if(token===generation)setBusy(false);}
    }
    $('rm-gen-summary')?.addEventListener('click',()=>draftField('summary'));
    $('rm-gen-job')?.addEventListener('click',()=>draftField('job'));
    $('rm-job')?.addEventListener('input',()=>{if($('rm-job-source'))$('rm-job-source').textContent='';});
    $('rm-revise')?.addEventListener('click', () => suggest(val('instruction')));
    $('rm-accept')?.addEventListener('click', accept);
    $('rm-reject')?.addEventListener('click', () => { cancelProposals(); status('Kept your existing draft.'); });
    $('rm-print')?.addEventListener('click', print);
    $('rm-pdf')?.addEventListener('click', pdf);

    const oldLogout = window.handleLogout;
    if (typeof oldLogout === 'function') {
        window.handleLogout = function (...args) {
            const result = oldLogout.apply(this, args);
            window.rmAccountChanged();
            return result;
        };
    }
})();
