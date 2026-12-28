/* Isolated interview UI, studio avatar lip-sync engine, and end-of-session controller. Raw camera/audio is never uploaded here. */
(() => {
    'use strict';

    const $ = id => document.getElementById(id);
    const root = $('iv-root');
    if (!root) return;

    const branches = {
        CSE: ['technical', 'coding'],
        IT: ['technical', 'coding'],
        'AI & Data Science': ['technical', 'coding'],
        'Cyber Security': ['technical', 'coding'],
        ECE: ['technical', 'electronics'],
        EEE: ['technical', 'electrical'],
        Mechanical: ['technical', 'design'],
        Civil: ['technical', 'structures'],
        Chemical: ['technical', 'process'],
        Biotechnology: ['technical', 'lab'],
        Aerospace: ['technical', 'design'],
        Automobile: ['technical', 'design'],
        Instrumentation: ['technical', 'electronics'],
        Biomedical: ['technical', 'lab'],
        Architecture: ['technical', 'design'],
        Other: ['technical']
    };

    const names = {
        technical: 'Technical interview',
        coding: 'Coding & problem solving',
        electronics: 'Electronics & circuits',
        electrical: 'Electrical systems',
        design: 'Engineering design',
        structures: 'Structures & construction',
        process: 'Process engineering',
        lab: 'Laboratory & applied science',
        hr: 'HR interview',
        behavioural: 'Behavioural interview',
        resume: 'Resume-based interview',
        project: 'Project-based interview',
        pressure: 'Pressure interview'
    };

    const labels = {
        CSE: 'Computer Science & Engineering',
        IT: 'Information Technology',
        ECE: 'Electronics & Communication Engineering',
        EEE: 'Electrical & Electronics Engineering',
        Mechanical: 'Mechanical Engineering',
        Civil: 'Civil Engineering'
    };

    const panel = [
        ['Aarav', 'Lead Technical Panelist', 'aarav'],
        ['Priya', 'Domain Specialist', 'priya'],
        ['Vikram', 'HR & Leadership Panel', 'vikram']
    ];

    // Calibrated 16:10 webcam crops for 1024x1024 studio portraits
    const AVATAR_SPECS = {
        aarav:  { sx: 190, sy: 45,  sw: 644, sh: 403 },
        priya:  { sx: 230, sy: 85,  sw: 620, sh: 388 },
        vikram: { sx: 205, sy: 165, sw: 640, sh: 400 }
    };

    const CLIENT_FALLBACKS = [
        'Walk me through a challenging technical problem you solved recently and why you chose your design.',
        'Explain the core architecture and trade-offs of a project or system you built in your academic work.',
        'How do you debug an unexpected failure under time constraints? Describe your step-by-step process.',
        'Tell me about a time you collaborated across differences of opinion and how you resolved it.',
        'If you had to scale your most recent project for ten times more users or load, what would you change first?'
    ];

    const diagramSVG = {
        flow: '<rect x="145" y="12" width="110" height="30" rx="12"/><path d="M200 42v20 M200 62l65 42-65 42-65-42z M135 104H65v62 M265 104h70v62"/><rect x="5" y="166" width="120" height="42"/><rect x="275" y="166" width="120" height="42"/><g stroke="none" fill="#162638" text-anchor="middle"><text x="200" y="32">Start</text><text x="200" y="108">x &gt; 0?</text><text x="88" y="96">No</text><text x="312" y="96">Yes</text><text x="65" y="190">Negative</text><text x="335" y="190">Positive</text></g>',
        circuit: '<path d="M45 78V35H112 M112 35l10 -12 15 24 15 -24 15 24 15 -12H215 M215 35l10 -12 15 24 15 -24 15 24 15 -12H355V180H45v-78 M25 78h40 M35 102h20"/><g stroke="none" fill="#162638"><text x="127" y="67">2 Ω</text><text x="230" y="67">4 Ω</text><text x="72" y="98">12 V</text></g>',
        beam: '<path d="M35 125H365 M60 125l-25 35h50z M340 125l-25 35h50z M200 30v83m-10-15 10 15 10-15"/><g stroke="none" fill="#162638" text-anchor="middle"><text x="200" y="25">P</text><text x="60" y="182">A</text><text x="340" y="182">B</text></g>',
        process: '<rect x="85" y="65" width="105" height="60"/><rect x="245" y="65" width="75" height="60"/><path d="M5 95h80m-10-6 10 6-10 6 M190 95h55m-10-6 10 6-10 6 M320 95h75m-10-6 10 6-10 6 M282 125v60m-6-10 6 10 6-10"/><g stroke="none" fill="#162638" text-anchor="middle"><text x="40" y="80">Feed</text><text x="137" y="99">Mixing tank</text><text x="282" y="99">Filter</text><text x="360" y="80">Product</text><text x="282" y="202">Reject</text></g>'
    };

    root.innerHTML = `
<style>
#iv-root .iv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px}
#iv-root .iv-panel{padding:18px;margin-bottom:16px}
#iv-root label{display:block;margin:8px 0}
#iv-root [hidden]{display:none!important}
#iv-root pre{white-space:pre-wrap;font:inherit;line-height:1.6}
#iv-root .iv-muted{opacity:.82;font-size:.9em}
#iv-root .iv-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
#iv-root .iv-studio-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;margin-bottom:16px;border-radius:14px;background:rgba(10,18,34,.82);border:1px solid rgba(56,189,248,.22)}
#iv-root .iv-studio-left,#iv-root .iv-studio-right{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#iv-root .iv-live-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.06em;background:rgba(239,68,68,.18);color:#fca5a5;border:1px solid rgba(239,68,68,.4)}
#iv-root .iv-live-dot{width:7px;height:7px;border-radius:50%;background:#ef4444;animation:iv-pulse 1.2s ease-in-out infinite}
#iv-root .iv-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:999px;font-size:12px;background:rgba(56,189,248,.12);color:#bae6fd;border:1px solid rgba(56,189,248,.24)}
#iv-root .iv-call-layout{display:grid;grid-template-columns:minmax(280px,.85fr) minmax(320px,1.25fr);gap:18px;align-items:start}
@media(max-width:920px){#iv-root .iv-call-layout{grid-template-columns:1fr}}
#iv-root #iv-panel{display:grid;gap:14px;margin-bottom:16px;align-items:stretch}
#iv-root #iv-panel.iv-panel-two{grid-template-columns:repeat(2,minmax(0,1fr))}
#iv-root #iv-panel.iv-panel-three{grid-template-columns:repeat(3,minmax(0,1fr))}
@media(max-width:860px){#iv-root #iv-panel.iv-panel-three,#iv-root #iv-panel.iv-panel-two{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}}
#iv-root .iv-person{position:relative;min-width:0;overflow:hidden;border:1px solid rgba(148,163,184,.28);border-radius:14px;padding:10px;background:linear-gradient(180deg,rgba(15,23,42,.92),rgba(9,13,26,.96));transition:box-shadow .25s ease,border-color .25s ease}
#iv-root .iv-person.talking{border-color:#22d3ee;box-shadow:0 0 0 2px rgba(34,211,238,.42),0 10px 28px rgba(8,145,178,.3)}
#iv-root .iv-avatar-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:10px;overflow:hidden;background:#08101d}
#iv-root .iv-speaking-pill{position:absolute;left:8px;top:8px;z-index:6;padding:3px 9px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.05em;background:rgba(8,145,178,.92);color:#fff;opacity:0;transition:opacity .2s ease;pointer-events:none}
#iv-root .iv-person.talking .iv-speaking-pill{opacity:1}
#iv-root .iv-avatar-img,#iv-root .iv-avatar-canvas,#iv-root .iv-avatar-stage .ps-avatar-stream{position:absolute;inset:0;width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;display:block;object-fit:cover}
#iv-root .iv-avatar-img{object-position:50% 22%}
#iv-root .iv-avatar-canvas{opacity:0;transition:opacity .25s ease;pointer-events:none}
#iv-root .iv-person-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding:2px 4px;font-size:13px;min-width:0}
#iv-root .iv-person-name{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
#iv-root .iv-person-mode{font-size:11px;opacity:.78;white-space:nowrap}
#iv-root .iv-wave{display:inline-block;width:8px;height:8px;background:#64748b;border-radius:50%;flex-shrink:0}
#iv-root .talking .iv-wave{background:#22d3ee;box-shadow:0 0 8px #22d3ee;animation:iv-wave .35s infinite alternate}
#iv-root .iv-cam{position:relative;width:100%;aspect-ratio:16/10;border-radius:12px;overflow:hidden;background:#060d19;border:1px solid rgba(148,163,184,.2)}
#iv-root #iv-eye-overlay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
#iv-root .iv-cam video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#081525;border-radius:12px;transform:scaleX(-1);display:block}
#iv-root .iv-you-tag{position:absolute;left:10px;top:10px;background:rgba(15,23,42,.85);color:#e2e8f0;padding:4px 9px;border-radius:6px;font-size:11px;font-weight:700;z-index:5}
#iv-root .iv-gaze{position:absolute;right:8px;top:8px;background:#101827e8;color:#fff;padding:5px 9px;border-radius:6px;font-size:12px;z-index:5;pointer-events:none}
#iv-root .iv-mic-track{height:4px;background:rgba(148,163,184,.2);border-radius:999px;overflow:hidden;margin-top:8px}
#iv-root .iv-mic-fill{height:100%;width:0%;background:linear-gradient(90deg,#22d3ee,#34d399);transition:width .09s linear}
#iv-root .iv-speaker-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;flex-wrap:wrap}
#iv-root .iv-eq{display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 6px}
#iv-root .iv-eq span{display:block;width:3px;height:4px;border-radius:3px;background:#38bdf8;transition:height .07s ease}
#iv-root .iv-diagram{background:#fff;color:#102033;padding:10px;border-radius:10px;max-width:500px;margin:10px 0}
#iv-root svg{width:100%;height:auto}
#iv-root .iv-typed-box{width:100%;margin-top:8px;min-height:92px;line-height:1.5;resize:vertical}
#iv-root .iv-interim{min-height:20px;font-size:12.5px;color:#7dd3fc;margin:6px 0 0;white-space:pre-wrap}
#iv-root .iv-turn-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;opacity:.88;margin-top:6px}
@keyframes iv-pulse{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes iv-wave{to{transform:scale(1.5)}}
</style>
<div class="subview-header">
  <div>
    <button class="back-link-btn" onclick="navigateTo('dashboard')">← Dashboard</button>
    <h2>AI Mock Interview Studio</h2>
    <p>Live AI interview panel with original interviewer photos, spoken questions, adaptive questions, and end-of-interview evaluation.</p>
  </div>
</div>
<div id="iv-setup" class="glass-panel iv-panel">
  <h3>Interview configuration</h3>
  <div class="iv-grid">
    <label>Academic branch<select class="form-input" id="iv-branch"><option value="">Select your branch</option></select></label>
    <label>Interview type<select class="form-input" id="iv-type" disabled></select></label>
    <label>Panel size<select class="form-input" id="iv-size"><option value="3">3 interviewers</option><option value="2">2 interviewers</option></select></label>
    <label>Questions<select class="form-input" id="iv-qcount"><option value="3">3 questions</option><option value="5" selected>5 questions</option><option value="8">8 questions</option><option value="10">10 questions</option></select></label>
  </div>
  <label id="iv-pressure-wrap" hidden>Pressure level<select class="form-input" id="iv-pressure"><option value="easy">Easy</option><option value="medium">Medium</option><option value="high">Complete pressure round</option></select></label>
  <div id="iv-context-wrap" hidden>
    <label id="iv-upload-label" for="iv-file">Upload file</label>
    <input type="file" id="iv-file" class="form-input">
    <label id="iv-desc-wrap">Project description (if no file)<textarea class="form-textarea" id="iv-desc" rows="5" maxlength="24000"></textarea></label>
    <p class="iv-muted">Only readable excerpts (up to 24,000 characters) are used. Remove personal identifiers before uploading.</p>
  </div>
  <p class="iv-muted">The panel waits patiently until you finish answering each question and click <strong>Finish answer</strong>. Overall scores and feedback are shown only after the full interview completes.</p>
  <div class="iv-actions">
    <button class="btn btn-primary" id="iv-start">Start interview</button>
    <button type="button" class="btn btn-secondary" data-client-ai-settings hidden style="display:none" onclick="window.openAPIKeysModal?.()">API Keys &amp; AI Settings</button>
  </div>
  <p id="iv-setup-status" role="status"></p>
</div>
<div id="iv-arena" hidden>
  <div class="iv-studio-bar">
    <div class="iv-studio-left">
      <span class="iv-live-pill"><span class="iv-live-dot"></span> LIVE INTERVIEW</span>
      <span class="iv-pill" id="iv-progress-pill">Question 1 of 5</span>
      <button type="button" class="iv-pill" id="iv-api-pill" style="cursor:pointer" onclick="window.openAPIKeysModal?.()">Studio Mode</button>
    </div>
    <div class="iv-studio-right">
      <span class="iv-pill" id="iv-clock" hidden>00:00</span>
    </div>
  </div>
  <div id="iv-panel"></div>
  <div class="iv-call-layout">
    <div class="iv-candidate-col">
      <div class="glass-panel iv-panel">
        <div class="iv-cam">
          <span class="iv-you-tag">CANDIDATE CAM</span>
          <video id="iv-video" autoplay muted playsinline></video>
          <canvas id="iv-eye-overlay" aria-hidden="true"></canvas>
          <span class="iv-gaze" id="iv-gaze">Camera gaze: loading</span>
        </div>
        <div class="iv-mic-track" aria-hidden="true"><div class="iv-mic-fill" id="iv-mic-bar"></div></div>
        <p id="iv-media" class="iv-muted" style="margin-top:6px"></p>
        <p id="iv-mic-status" class="iv-muted" role="status"></p>
        <button id="iv-retry-camera" class="btn btn-secondary" type="button" hidden>Retry camera analysis</button>
      </div>
    </div>
    <div class="iv-question-col">
      <div class="glass-panel iv-panel">
        <div class="iv-speaker-row">
          <strong id="iv-speaker" style="color:#67e8f9">Panelist</strong>
          <div class="iv-eq" id="iv-eq" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
        </div>
        <h3 id="iv-question" style="margin:6px 0 10px;line-height:1.45"></h3>
        <div id="iv-diagram" class="iv-diagram" hidden></div>
        <div class="iv-turn-meta">
          <span id="iv-status" role="status"></span>
          <span id="iv-turn-timer" hidden style="font-variant-numeric:tabular-nums">00:00</span>
        </div>
        <label for="iv-typed" class="iv-muted" style="margin:10px 0 2px">Your answer (voice transcript + editable text — take your time):</label>
        <textarea id="iv-typed" class="form-textarea iv-typed-box" rows="4" maxlength="4000" placeholder="Speak naturally into your mic (transcript appears here), or type your answer. Click 'Finish answer' when ready..."></textarea>
        <p id="iv-transcript" class="iv-interim"></p>
        <p id="iv-voice-note" class="iv-muted" role="status"></p>
        <div class="iv-actions">
          <button class="btn btn-secondary" id="iv-retry-mic" type="button" disabled>Retry microphone</button>
          <button class="btn btn-secondary" id="iv-cloud-record" type="button" disabled>Record with Whisper</button>
          <button class="btn btn-primary" id="iv-submit" disabled>Finish answer</button>
          <button class="btn btn-secondary" id="iv-skip" disabled>Skip question</button>
          <button class="btn btn-secondary" id="iv-end">End interview</button>
        </div>
      </div>
    </div>
  </div>
</div>
<div id="iv-results" class="glass-panel iv-panel" hidden>
  <h3>Final Interview Results</h3>
  <pre id="iv-local"></pre>
  <pre id="iv-ai" role="status"></pre>
  <button class="btn btn-primary" id="iv-restart">New interview</button>
</div>`;

    for (const b of Object.keys(branches)) $('iv-branch').add(new Option(labels[b] || b, b));

    function types() {
        const b = $('iv-branch').value;
        const t = $('iv-type');
        t.replaceChildren();
        t.disabled = !branches[b];
        t.add(new Option('Select interview type', ''));
        if (branches[b]) {
            for (const k of [...branches[b], 'hr', 'behavioural', 'resume', 'project', 'pressure']) {
                t.add(new Option(names[k], k));
            }
        }
        configure();
    }

    function configure() {
        const t = $('iv-type').value;
        $('iv-pressure-wrap').hidden = t !== 'pressure';
        $('iv-context-wrap').hidden = !['resume', 'project'].includes(t);
        $('iv-desc-wrap').hidden = t !== 'project';
        $('iv-upload-label').textContent = t === 'resume' ? 'Resume upload (required)' : 'Project file (optional)';
        $('iv-file').accept = t === 'resume' ? '.pdf,.docx,.txt' : '.pdf,.docx,.txt,.md,.zip,.py,.js,.java,.cpp,.c,.html,.sql';
        $('iv-file').value = '';
        $('iv-desc').value = '';
    }

    $('iv-branch').onchange = types;
    $('iv-type').onchange = configure;
    types();

    let session = null;
    let starting = false;
    let generation = 0;

    const alive = s => session === s && !s.ended;

    function formatClock(sec) {
        const total = Math.max(0, Math.floor(sec));
        const m = String(Math.floor(total / 60)).padStart(2, '0');
        const s = String(total % 60).padStart(2, '0');
        return `${m}:${s}`;
    }

    function voiceModeLabel() {
        return window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function'
            ? 'Browser voice + original portrait' : 'Original portrait · read question';
    }

    function updateApiPill(s) {
        const pill = $('iv-api-pill');
        if (!pill || !s) return;
        const aiCfg = window.PrepAIConfig?.get?.();
        const srv = window.PrepAIConfig?.getStatus?.();
        const persona = panel[s.turns.length % s.size][2];
        const aiText = s.usedFallback
            ? 'Curated Questions'
            : (aiCfg?.provider && aiCfg.provider !== 'auto'
                ? aiCfg.provider.toUpperCase()
                : (srv?.ai?.configured ? String(srv.ai.provider || 'AI').toUpperCase() : 'AI Auto'));
        const voiceText = voiceModeLabel(persona);
        pill.textContent = `${aiText} · ${voiceText}`;
    }

    async function request(path, payload, signal) {
        const controller = new AbortController();
        const cancel = () => controller.abort();
        if (signal?.aborted) cancel();
        else signal?.addEventListener('abort', cancel, { once: true });
        const timer = setTimeout(cancel, path === 'next' ? 18000 : 35000);
        try {
            const r = await fetch('/api/interview/' + path, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: controller.signal
            });
            const j = await r.json();
            if (!r.ok) throw Error(j.error || 'AI request failed');
            if (path === 'next' && (typeof j.question !== 'string' || !j.question.trim())) throw Error('No question returned');
            return j;
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', cancel);
        }
    }

    async function extract(file) {
        if (file.size > 15 * 1024 * 1024) throw Error('File is too large (15 MB maximum).');
        const ext = file.name.split('.').pop().toLowerCase();
        let text = '';
        if (ext === 'pdf') {
            if (!window.pdfjsLib) throw Error('PDF reader unavailable. Try TXT.');
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
            try {
                for (let i = 1; i <= Math.min(pdf.numPages, 25) && text.length < 24000; i++) {
                    const pg = await pdf.getPage(i);
                    text += (await pg.getTextContent()).items.map(x => x.str).join(' ') + '\n';
                }
            } finally {
                await pdf.destroy();
            }
        } else if (ext === 'docx') {
            if (!window.mammoth) throw Error('DOCX reader unavailable. Try TXT.');
            text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
        } else if (ext === 'zip') {
            const fd = new FormData();
            fd.append('file', file);
            const r = await fetch('/api/interview/project-zip', { method: 'POST', body: fd });
            const j = await r.json();
            if (!r.ok) throw Error(j.error);
            text = j.text;
        } else if (['txt', 'md', 'py', 'js', 'java', 'cpp', 'c', 'html', 'sql'].includes(ext)) {
            text = await file.slice(0, 100000).text();
        } else {
            throw Error('Unsupported file format.');
        }
        if (!text.trim()) throw Error('No readable text found in the file.');
        return text.slice(0, 24000);
    }

    function diagram(key) {
        const el = $('iv-diagram');
        el.hidden = !diagramSVG[key];
        el.innerHTML = diagramSVG[key]
            ? `<svg viewBox="0 0 400 220" role="img" aria-label="Technical interview diagram" fill="none" stroke="#162638" stroke-width="2" font-size="13">${diagramSVG[key]}</svg>`
            : '';
    }

    // Clean HD webcam framing with smooth studio breathing, natural emphasis zoom, and bottom voice spectrum bar.
    function drawAvatarSlot(slot, now) {
        const { canvas, img, spec } = slot;
        if (!canvas || !img || !img.complete || !img.naturalWidth || typeof canvas.getContext !== 'function') return;
        let ctx;
        try {
            ctx = canvas.getContext('2d');
        } catch (e) {
            return;
        }
        if (!ctx) return;

        slot.smooth += (slot.target - slot.smooth) * 0.25;
        const level = slot.smooth;
        const W = canvas.width;
        const H = canvas.height;
        const zoom = 1 + 0.014 * Math.sin(now * 0.0014 + slot.seed) + level * 0.025;
        const panX = Math.sin(now * 0.001 + slot.seed) * 1.6;
        const panY = Math.cos(now * 0.0013 + slot.seed) * 1.4 - level * 2.2;

        ctx.clearRect(0, 0, W, H);
        ctx.save();
        ctx.translate(W / 2 + panX, H * 0.45 + panY);
        ctx.scale(zoom, zoom);
        ctx.translate(-W / 2, -H * 0.45);
        ctx.drawImage(img, spec.sx, spec.sy, spec.sw, spec.sh, -6, -6, W + 12, H + 12);
        ctx.restore();

        // Subtle studio audio waveform strip along bottom border only (keeps face 100% clean)
        if (level > 0.02) {
            const grad = ctx.createLinearGradient(0, H - 46, 0, H);
            grad.addColorStop(0, 'rgba(8, 16, 29, 0)');
            grad.addColorStop(1, 'rgba(8, 16, 29, 0.72)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, H - 46, W, 46);

            const bars = 28;
            const gap = 4;
            const bw = 5;
            const totalW = bars * bw + (bars - 1) * gap;
            const startX = (W - totalW) / 2;
            const phase = now * 0.014;
            ctx.fillStyle = 'rgba(56, 189, 248, 0.88)';
            for (let b = 0; b < bars; b++) {
                const centerWeight = 1 - Math.abs(b - (bars - 1) / 2) / (bars / 2);
                const wave = 0.25 + 0.75 * Math.abs(Math.sin(phase + b * 0.65));
                const bh = Math.max(3, Math.round((3 + level * 22 * wave) * (0.4 + 0.6 * centerWeight)));
                ctx.fillRect(startX + b * (bw + gap), H - 8 - bh, bw, bh);
            }
        }

        if (canvas.style) canvas.style.opacity = '1';
    }

    function updateEqualizer(level) {
        const eq = $('iv-eq');
        if (!eq || !eq.children) return;
        const bars = eq.children;
        const t = performance.now() * 0.015;
        for (let idx = 0; idx < bars.length; idx++) {
            const bar = bars[idx];
            if (!bar?.style) continue;
            if (level <= 0.02) {
                bar.style.height = '4px';
            } else {
                const wave = 0.35 + 0.65 * Math.abs(Math.sin(t + idx * 0.75));
                bar.style.height = Math.round(4 + level * wave * 15) + 'px';
            }
        }
    }

    function setSpeakLevel(s, slotIndex, level) {
        if (!s || !alive(s)) return;
        const clamped = Math.max(0, Math.min(1, Number(level) || 0));
        if (s.avatarSlots?.[slotIndex]) {
            s.avatarSlots[slotIndex].target = clamped;
        }
        updateEqualizer(clamped);
    }

    function startAvatarLoop(s) {
        if (typeof requestAnimationFrame !== 'function') return;
        const tick = now => {
            if (!alive(s)) return;
            for (const slot of s.avatarSlots) drawAvatarSlot(slot, now);
            s.avatarRaf = requestAnimationFrame(tick);
        };
        s.avatarRaf = requestAnimationFrame(tick);
    }

    function renderPanel(s) {
        const container = $('iv-panel');
        container.className = s.size === 2 ? 'iv-panel-two' : 'iv-panel-three';
        container.replaceChildren();
        s.avatarSlots = [];
        for (const [i, [name, role, key]] of panel.slice(0, s.size).entries()) {
            const card = document.createElement('div');
            card.className = 'iv-person';
            card.id = 'iv-person-' + i;

            const stage = document.createElement('div');
            stage.className = 'iv-avatar-stage';

            const badge = document.createElement('span');
            badge.className = 'iv-speaking-pill';
            badge.textContent = 'SPEAKING';

            const img = document.createElement('img');
            img.className = 'iv-avatar-img';
            img.src = `assets/${key}.jpg`;
            img.alt = `${name}, ${role}`;

            const canvas = document.createElement('canvas');
            canvas.className = 'iv-avatar-canvas';
            canvas.width = 480;
            canvas.height = 300;
            stage.append(badge, img, canvas);

            const meta = document.createElement('div');
            meta.className = 'iv-person-meta';

            const nameWrap = document.createElement('div');
            nameWrap.className = 'iv-person-name';
            const dot = document.createElement('span');
            dot.className = 'iv-wave';
            const strong = document.createElement('strong');
            strong.textContent = name;
            const roleSpan = document.createElement('span');
            roleSpan.textContent = `· ${role}`;
            nameWrap.append(dot, strong, roleSpan);

            const modeSpan = document.createElement('small');
            modeSpan.className = 'iv-person-mode';
            modeSpan.textContent = voiceModeLabel(key);

            meta.append(nameWrap, modeSpan);
            card.append(stage, meta);
            container.append(card);

            s.avatarSlots.push({
                card,
                stage,
                img,
                canvas,
                modeEl: modeSpan,
                spec: AVATAR_SPECS[key] || AVATAR_SPECS.aarav,
                seed: (i + 1) * 1.9,
                target: 0,
                smooth: 0
            });
        }
        startAvatarLoop(s);
    }

    function activeSpeaker(s, index) {
        for (let n = 0; n < panel.length; n++) {
            const card = $('iv-person-' + n);
            if (!card) continue;
            card.classList.toggle('talking', n === index);
            if (s?.avatarSlots?.[n]) {
                s.avatarSlots[n].target = n === index ? 0.1 : 0;
                if (n === index) s.avatarSlots[n].modeEl.textContent = voiceModeLabel(panel[n][2]);
            }
        }
        if (index < 0) updateEqualizer(0);
    }

    function speak(s, text, cb) {
        // Keep the original photo-based studio and its existing persona voice.
        // Do not invoke the illustrated avatar or any paid speech provider.
        updateApiPill(s);
        speakLocal(s, text, cb);
    }

    function speakLocal(s, text, cb) {
        const i = s.turns.length % s.size;
        activeSpeaker(s, i, true);
        $('iv-speaker').textContent = panel[i][0] + ' · ' + panel[i][1];
        $('iv-voice-note').textContent = '';

        let finished = false;
        let cadenceTimer = null;
        let wordBoost = 0;

        const done = () => {
            if (finished) return;
            finished = true;
            clearTimeout(s.speechTimer);
            clearInterval(cadenceTimer);
            s.cadenceTimer = null;
            s.utterance = null;
            setSpeakLevel(s, i, 0);
            activeSpeaker(s, -1, true);
            if (alive(s)) cb();
        };

        const runWebSpeech = () => {
            if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
                $('iv-voice-note').textContent = 'Interviewer voice unavailable; read the displayed question.';
                done();
                return;
            }
            try {
                const u = new SpeechSynthesisUtterance(text);
                s.utterance = u;
                window.speechSynthesis.resume();
                u.lang = 'en-IN';
                const pace=s.type==='pressure'?({easy:1,medium:1.08,high:1.15}[s.pressure]||1):1;
                u.rate=Math.max(.8,Math.min(1.5,pace*(Number(AppState.voiceSettings.rate)||1)));
                u.pitch=Math.max(.8,Math.min(1.3,(i===1?1.07:.95)*(Number(AppState.voiceSettings.pitch)||1)));
                const voice=getVoiceForPersona(panel[i][2]);
                if(voice){u.voice=voice;u.lang=voice.lang;}
                else $('iv-voice-note').textContent='Matching Indian English voice unavailable; using the browser default.';

                let step = 0;
                u.onboundary = () => { wordBoost = 0.92; };
                u.onend = done;
                u.onerror = () => {
                    if (alive(s)) $('iv-voice-note').textContent = 'Interviewer voice playback unavailable; read the displayed question.';
                    done();
                };
                cadenceTimer = setInterval(() => {
                    if (!alive(s) || finished) { clearInterval(cadenceTimer); return; }
                    step += 0.45;
                    wordBoost *= 0.72;
                    const syllable = 0.16 + Math.abs(Math.sin(step * 1.45) * Math.cos(step * 0.58)) * 0.44;
                    setSpeakLevel(s, i, Math.min(1, syllable + wordBoost * 0.55));
                }, 55);
                s.cadenceTimer = cadenceTimer;
                s.speechTimer = setTimeout(() => {
                    try { speechSynthesis.cancel(); } catch (e) { }
                    done();
                }, Math.min(45000, Math.max(8000, text.length * 110)));
                speechSynthesis.speak(u);
            } catch (e) {
                done();
            }
        };

        runWebSpeech();
    }

    function data(s) {
        return {
            branch: s.branch,
            type: s.type,
            pressure: s.pressure,
            context: s.context,
            history: s.turns.map(({ question, answer, outcome }) => ({ question, answer, outcome })),
            recent_questions: readRecent(s),
            ai_config: window.PrepAIConfig?.get?.()
        };
    }

    function recentKey(s){return 'prepsmart.iv.questions.v2.'+((AppState.currentUser?.id ? 'server:'+AppState.currentUser.id : AppState.currentUser?.email)||'local')+'.'+s.branch+'.'+s.type;}
    function readRecent(s){try{const a=JSON.parse(localStorage.getItem(recentKey(s))||'[]');return Array.isArray(a)?a.slice(-40):[];}catch(e){return [];}}
    function remember(s,q){try{localStorage.setItem(recentKey(s),JSON.stringify([...readRecent(s),q].slice(-40)));}catch(e){}}
    function clientFallbackQuestion(s) {
        const seen=new Set([...readRecent(s),...s.turns.map(t=>t.question)]);
        const choices=CLIENT_FALLBACKS.filter(q=>!seen.has(q));
        return choices[Math.floor(Math.random()*choices.length)]||'Describe one new challenge in '+s.branch+' and explain how you would approach it.';
    }

    async function next(s) {
        if (!alive(s)) return;
        $('iv-results').hidden = true;

        if (Date.now() >= s.deadline || s.turns.length >= s.maxQuestions) {
            finish(s, 'Interview complete');
            return;
        }

        s.phase = 'thinking';
        $('iv-submit').disabled = true;
        $('iv-skip').disabled = true;
        $('iv-progress-pill').textContent = `Question ${s.turns.length + 1} of ${s.maxQuestions}`;
        $('iv-status').textContent = `Preparing question ${s.turns.length + 1} of ${s.maxQuestions}…`;
        $('iv-transcript').textContent = '';
        if ($('iv-typed')) $('iv-typed').value = '';
        if ($('iv-turn-timer')) $('iv-turn-timer').textContent = '00:00';
        s.question = null;
        diagram(null);

        let j;
        try {
            const aiCfg = window.PrepAIConfig?.get?.();
            const allowFallback = !aiCfg || aiCfg.provider === 'auto' || s.turns.length > 0;
            if (s.pressure === 'high') { j = {question: clientFallbackQuestion(s), diagram:null, fallback:true}; } else j = await request('next', { ...data(s), allow_fallback: allowFallback }, s.controller.signal);
        } catch (e) {
            if (!alive(s)) return;
            s.usedFallback = true;
            j = { question: clientFallbackQuestion(s), diagram: null, fallback: true };
        }

        if (!alive(s)) return;
        if (j.fallback) s.usedFallback = true;
        s.question = j.question;
        remember(s,j.question);
        $('iv-question').textContent = j.question;
        diagram(j.diagram);
        updateApiPill(s);
        s.phase = 'speaking';
        $('iv-status').textContent = `Question ${s.turns.length + 1} of ${s.maxQuestions} — Interviewer speaking…`;
        speak(s, j.question, () => listen(s));
    }

    function stopRecognition(s) {
        const r = s.rec;
        s.rec = null;
        clearTimeout(s.recRestart);
        if (r) {
            r.onresult = r.onend = r.onerror = r.onstart = r.onaudiostart = null;
            try { r.abort(); } catch (e) { }
        }
    }

    function appendVoiceSegment(s, chunk) {
        const clean = chunk.trim();
        if (!clean) return;
        s.final = (s.final + ' ' + clean).trim().slice(0, 4000);
        const box = $('iv-typed');
        if (box) {
            const cur = box.value.trim();
            box.value = (cur ? cur + ' ' + clean : clean).slice(0, 4000);
        }
    }

    function listen(s) {
        if (!alive(s)) return;
        s.phase = 'listening';
        s.final = '';
        s.interim = '';
        s.answerStart = performance.now();
        s.lastSpoken = 0;
        s.heard = false;
        s.answerSeconds = 0;
        s.metrics.previousAudioTime = null;
        s.metrics.quietRun = 0;

        $('iv-submit').disabled = false;
        $('iv-cloud-record').disabled = s.pressure === 'high' || !window.PrepSpeech;
        $('iv-retry-mic').disabled = false;
        s.recFailures = 0;
        s.audioContext?.resume().catch(()=>{});
        $('iv-skip').disabled = false;
        $('iv-status').textContent = 'Listening — answer in full and click "Finish answer" when done.';
        if ($('iv-turn-timer')) $('iv-turn-timer').hidden = s.pressure !== 'high';
        if (s.pressure === 'high') $('iv-status').textContent = 'Rapid-fire: answer within 20 seconds.';
        recognize(s);

        clearInterval(s.answerTimer);
        s.answerTimer = setInterval(() => {
            if (!alive(s) || s.phase !== 'listening') return;
            const elapsed = (performance.now() - s.answerStart) / 1000;
            if ($('iv-turn-timer')) $('iv-turn-timer').textContent = formatClock(s.pressure === 'high' ? Math.max(0, 20-elapsed) : elapsed);
            if (s.pressure === 'high' && elapsed >= 20) { submit(s, 'answered'); return; }
            if ($('iv-clock')) $('iv-clock').textContent = formatClock((Date.now() - s.startedAt) / 1000);
        }, 350);
    }

    function recognize(s) {
        if (!alive(s) || s.phase !== 'listening' || s.rec || s.cloudRecording) return;
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
            $('iv-status').textContent = 'Live transcription is unavailable in this browser. Use Record with Whisper or type below.';
            return;
        }
        let r;
        try { r = new SR(); } catch (_) { $('iv-status').textContent = 'Voice transcription unavailable. Type your answer below.'; return; }
        s.rec = r;
        r.lang = 'en-IN';
        r.continuous = true;
        r.interimResults = true;
        r.onstart = () => { if (alive(s) && s.rec === r) $('iv-status').textContent = 'Microphone listening — speak your answer.'; };
        r.onaudiostart = () => { if (alive(s) && s.rec === r) $('iv-mic-status').textContent = 'Microphone audio detected.'; };

        r.onresult = e => {
            if (!alive(s) || s.rec !== r || s.phase !== 'listening') return;
            let interim = '';
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const t = e.results[i][0].transcript;
                if (e.results[i].isFinal) {
                    appendVoiceSegment(s, t);
                } else {
                    interim += t;
                }
            }
            s.interim = interim.slice(0, 4000);
            if (interim.trim() || s.final.trim()) {
                s.recFailures = 0;
                s.heard = true;
                s.lastSpoken = performance.now();
            }
            $('iv-transcript').textContent = s.interim ? `Live voice: ${s.interim}` : '';
        };

        r.onend = () => {
            if (!alive(s) || s.rec !== r || s.phase !== 'listening') return;
            if (s.interim) {
                appendVoiceSegment(s, s.interim);
                s.interim = '';
                $('iv-transcript').textContent = '';
            }
            s.rec = null;
            if (++s.recFailures > 4) { $('iv-status').textContent = 'No speech result. Retry microphone, use Record with Whisper, or type.'; return; }
            s.recRestart = setTimeout(() => recognize(s), 350);
        };

        // Never end the interview on speech-recognition errors; let user speak or type
        r.onerror = e => {
            if (!alive(s) || s.rec !== r) return;
            if (e.error === 'no-speech' || e.error === 'aborted') return;
            if (s.interim) { appendVoiceSegment(s, s.interim); s.interim = ''; }
            stopRecognition(s);
            const reason = ({'not-allowed':'microphone permission denied','service-not-allowed':'browser transcription service blocked','network':'transcription service network error','audio-capture':'microphone unavailable'})[e.error] || e.error;
            $('iv-status').textContent = `Voice capture paused (${reason}); retry microphone or use Record with Whisper. You may also type.`;
        };

        try {
            const track = s.stream?.getAudioTracks().find(t => t.readyState === 'live');
            try { if (track) r.start(track); else r.start(); } catch (e) { r.start(); }
        } catch (e) {
            s.rec = null;
            $('iv-status').textContent = 'Microphone transcription could not start. Retry microphone or use Record with Whisper.';
        }
    }

    function collectCurrentAnswer(s) {
        if (s.interim) {
            appendVoiceSegment(s, s.interim);
            s.interim = '';
        }
        const typed = ($('iv-typed')?.value || '').trim();
        return (typed || s.final).trim().slice(0, 4000);
    }

    function submit(s, outcome) {
        if (!alive(s) || s.phase !== 'listening') return;
        s.phase = 'transition';
        s.cloudRecording?.abort();
        $('iv-cloud-record').disabled = true;
        $('iv-retry-mic').disabled = true;
        clearInterval(s.answerTimer);
        stopRecognition(s);

        const answer = outcome === 'skipped' ? '' : collectCurrentAnswer(s);
        if (!answer && outcome === 'answered') outcome = 'timeout';

        s.turns.push({
            question: s.question,
            answer,
            outcome,
            seconds: Math.max(1, (performance.now() - s.answerStart) / 1000),
            voiced: s.answerSeconds
        });

        $('iv-submit').disabled = true;
        $('iv-skip').disabled = true;
        $('iv-transcript').textContent = '';
        $('iv-results').hidden = true;

        next(s);
    }

    // Gaze proxy from iris position within each eye and rough head orientation. Not calibrated eye tracking.
    function gazeSample(l) {
        if (!l || l.length < 478) return null;
        const eye = (a, b, top, bottom, iris) => {
            const p = l[a], q = l[b], r = l[iris], u = l[top], v = l[bottom];
            const dx = q.x - p.x, dy = q.y - p.y, den = dx * dx + dy * dy;
            const height = Math.abs(v.y - u.y);
            if (den < 0.00002 || height < 0.005) return null;
            const horizontal = ((r.x - p.x) * dx + (r.y - p.y) * dy) / den;
            const vertical = (r.y - u.y) / (v.y - u.y);
            return Math.abs(horizontal - 0.5) < 0.21 && vertical > 0.12 && vertical < 0.88;
        };
        const a = eye(33, 133, 159, 145, 468);
        const b = eye(362, 263, 386, 374, 473);
        if (a === null || b === null) return null;
        const left = l[234], right = l[454], nose = l[1];
        const ratio = (nose.x - left.x) / (right.x - left.x);
        return a && b && ratio > 0.30 && ratio < 0.70;
    }

    function drawEyes(v, landmarks, gaze) {
        const canvas = $('iv-eye-overlay');
        if (!canvas || !v.videoWidth || !v.videoHeight) return;
        const w = v.clientWidth, h = v.clientHeight;
        if (!w || !h) return;
        if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; }
        const c = canvas.getContext('2d');
        if (!c) return;
        c.clearRect(0,0,w,h);
        if (!landmarks || gaze === null) return;
        const scale=Math.max(w/v.videoWidth,h/v.videoHeight);
        const dx=(w-v.videoWidth*scale)/2, dy=(h-v.videoHeight*scale)/2;
        c.strokeStyle=gaze?'#34d399':'#fbbf24'; c.lineWidth=2;
        for(const i of [468,473]){
            const p=landmarks[i];
            if(!p)continue;
            const x=w-(dx+p.x*v.videoWidth*scale), y=dy+p.y*v.videoHeight*scale;
            c.beginPath(); c.arc(x,y,9,0,Math.PI*2); c.stroke();
        }
    }

    function updateFace(s, now) {
        const v = $('iv-video');
        if (v.readyState < 2 || v.currentTime === s.lastVideo) return;
        s.lastVideo = v.currentTime;
        const result = s.face.detectForVideo(v, now), m = s.metrics;
        m.faceFrames++;
        const l = result.faceLandmarks?.[0];
        if (!l) { drawEyes(v,null,null); $('iv-gaze').textContent = 'Face not visible — center yourself in frame'; return; }
        m.visible++;
        const n = l[1];
        if (n.x > 0.2 && n.x < 0.8 && n.y > 0.15 && n.y < 0.85) m.centered++;
        const map = Object.fromEntries((result.faceBlendshapes?.[0]?.categories || []).map(x => [x.categoryName, x.score]));
        for (const [arr, keys] of [[m.smile, ['mouthSmileLeft', 'mouthSmileRight']], [m.brow, ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight']], [m.mouth, ['jawOpen']]]) {
            if (keys.every(k => Number.isFinite(map[k]))) arr.push(keys.reduce((sum, k) => sum + map[k], 0) / keys.length);
        }
        const g = gazeSample(l);
        drawEyes(v,l,g);
        if (g !== null) {
            s.gaze.push(Number(g));
            $('iv-gaze').textContent = `Camera gaze est.: ${Math.round(100 * s.gaze.slice(-20).reduce((a, b) => a + b, 0) / Math.min(20, s.gaze.length))}%`;
        } else {
            $('iv-gaze').textContent = 'Camera gaze: tracking uncertain';
        }
    }

    function updatePose(s, now) {
        const v = $('iv-video');
        if (v.readyState < 2 || v.currentTime === s.lastPose) return;
        s.lastPose = v.currentTime;
        const l = s.pose.detectForVideo(v, now).landmarks?.[0];
        if (!l) return;
        const [a, b, c, d] = [l[11], l[12], l[23], l[24]];
        if (![a, b, c, d].every(p => p && p.visibility >= 0.6)) return;
        const shoulderWidth = Math.abs(a.x - b.x);
        const dy = (c.y + d.y - a.y - b.y) / 2;
        if (shoulderWidth < 0.06 || dy < 0.08) return;
        const aspect = v.videoWidth / v.videoHeight || 1;
        s.posture.push({
            tilt: Math.abs(Math.atan2(a.y - b.y, (a.x - b.x) * aspect) * 180 / Math.PI) % 180,
            lean: Math.abs(Math.atan2((c.x + d.x - a.x - b.x) * aspect / 2, dy) * 180 / Math.PI)
        });
    }

    const visionRoots = ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21', 'https://unpkg.com/@mediapipe/tasks-vision@0.10.21'];
    function visionTimeout(task, label, dispose) {
        let expired=false, timer;
        const pending=Promise.resolve(task).then(value=>{if(expired){dispose?.(value);throw Error(label+' timed out');}return value;});
        return Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error(label+' timed out'));},25000);})]).finally(()=>clearTimeout(timer));
    }
    async function models(s) {
        if (s.modelLoading || !alive(s)) return;
        s.modelLoading = true;
        $('iv-retry-camera').hidden = true;
        $('iv-media').textContent = 'Loading face and posture models…';
        let error;
        try {
            for (const root of visionRoots) {
                if (!alive(s)) return;
                try {
                    const { FaceLandmarker, PoseLandmarker, FilesetResolver } = await visionTimeout(import(root + '/vision_bundle.mjs'),'Vision library');
                    const wasm = await visionTimeout(FilesetResolver.forVisionTasks(root + '/wasm'),'Vision runtime');
                    if (!alive(s)) return;
                    if (!s.face) {
                        const face = await visionTimeout(FaceLandmarker.createFromOptions(wasm, {baseOptions:{modelAssetPath:pptFaceModel,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true}),'Face model',m=>m.close());
                        if (!alive(s)) { face.close(); return; }
                        s.face=face;
                    }
                    $('iv-gaze').textContent = 'Camera gaze: waiting for face';
                    if (!s.pose) {
                        const pose = await visionTimeout(PoseLandmarker.createFromOptions(wasm, {baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1}),'Posture model',m=>m.close());
                        if (!alive(s)) { pose.close(); return; }
                        s.pose=pose;
                    }
                    break;
                } catch(e) { error=e; }
            }
            if (!alive(s)) return;
            if(s.face && s.pose) $('iv-media').textContent='Face and posture tracking active. Frame your shoulders and upper body.';
            else {
                $('iv-media').textContent=(s.face?'Face tracking active; posture model unavailable.':'Camera preview active; face analysis model unavailable.')+' Retry camera analysis.';
                if (!s.face) $('iv-gaze').textContent='Camera gaze: model unavailable';
                $('iv-retry-camera').hidden=false;
                console.warn('Interview vision initialization failed:',error?.message||'unknown');
            }
        } finally { s.modelLoading=false; }
    }

    function updateCandidateMicBar(s) {
        const bar = $('iv-mic-bar');
        if (!bar?.style || !s.audioBuffer) return;
        if (s.phase !== 'listening') {
            bar.style.width = '0%';
            return;
        }
        let sum = 0;
        for (let idx = 0; idx < s.audioBuffer.length; idx += 4) {
            const sample = s.audioBuffer[idx];
            sum += sample * sample;
        }
        const rms = Math.sqrt(sum / (s.audioBuffer.length / 4));
        bar.style.width = Math.min(100, Math.round(rms * 520)) + '%';
    }

    function media(s) {
        try {
            s.audioSource = s.audioContext.createMediaStreamSource(s.stream);
            s.analyser = s.audioContext.createAnalyser();
            s.analyser.fftSize = 2048;
            s.audioBuffer = new Float32Array(2048);
            s.audioSource.connect(s.analyser);
        } catch (e) {
            s.analyser = null;
            $('iv-mic-status').textContent='Microphone meter unavailable. Retry microphone.';
        }
        models(s);
        s.measureTimer = setInterval(() => {
            if (!alive(s)) return;
            if (!s.stream.getTracks().every(t => t.readyState === 'live' && t.enabled)) {
                finish(s, 'Required device disconnected');
                return;
            }
            if ($('iv-clock')) $('iv-clock').textContent = formatClock((Date.now() - s.startedAt) / 1000);
            if (document.hidden) return;
            const now = performance.now();
            if (s.phase === 'listening' && s.analyser) {
                try {
                    const before = s.metrics.audioSeconds, quiet = s.metrics.quietSeconds;
                    if (s.audioContext.state === 'running') {
                        pptReadAudio(s, now);
                        updateCandidateMicBar(s);
                        $('iv-mic-status').textContent=s.stream.getAudioTracks().some(t=>t.muted)?'Microphone muted by browser or device.':'Microphone active — speak to see the level meter.';
                    } else $('iv-mic-status').textContent='Microphone analyzer suspended. Click Retry microphone.';
                    const voiced = (s.metrics.audioSeconds - before) - (s.metrics.quietSeconds - quiet);
                    if (voiced > 0) {
                        s.answerSeconds += voiced;
                        if (s.heard) s.lastSpoken = now;
                    }
                } catch (e) {
                    s.analyser = null;
                    $('iv-mic-status').textContent='Microphone analysis failed. Retry microphone.';
                }
            }
            if (s.face && now - (s.faceTick || 0) > 280) {
                s.faceTick = now;
                try { updateFace(s, now); } catch (e) { s.face.close(); s.face = null; drawEyes($('iv-video'),null,null); $('iv-gaze').textContent = 'Camera gaze: tracking unavailable'; $('iv-retry-camera').hidden=false; }
            }
            if (s.pose && now - (s.poseTick || 0) > 500) {
                s.poseTick = now;
                try { updatePose(s, now); } catch (e) { s.pose.close(); s.pose = null; $('iv-retry-camera').hidden=false; }
            }
        }, 100);
    }

    async function start() {
        if (window.PrepStudy?.blocked('interview')) return;
        if (starting || session) return;
        const b = $('iv-branch').value, t = $('iv-type').value;
        if (!branches[b] || !t) {
            $('iv-setup-status').textContent = 'Select your branch and interview type.';
            return;
        }
        if (!navigator.mediaDevices?.getUserMedia) {
            $('iv-setup-status').textContent = 'Use a modern browser on localhost/HTTPS with camera and microphone access.';
            return;
        }
        const file = $('iv-file').files[0], desc = $('iv-desc').value.trim();
        if (t === 'resume' && !file || t === 'project' && !file && !desc) {
            $('iv-setup-status').textContent = 'Provide the required resume or project information.';
            return;
        }

        starting = true;
        try { unlockBrowserAudio(); } catch (_) {}
        const token = ++generation;
        const button = $('iv-start');
        button.disabled = true;
        $('iv-results').hidden = true;

        let stream, ctx;
        try {
            const C = window.AudioContext || window.webkitAudioContext;
            if (C) {
                ctx = new C();
                ctx.resume().catch(() => { });
            }
            let context = '';
            if (['resume', 'project'].includes(t)) {
                if (file) {
                    $('iv-setup-status').textContent = 'Reading uploaded document…';
                    context = await extract(file);
                } else {
                    context = desc;
                }
            }
            if (token !== generation) return;

            $('iv-setup-status').textContent = 'Allow both camera and microphone to continue…';
            stream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 640 }, height: { ideal: 480 } },
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false }
            });
            if (token !== generation) return;
            if (!stream.getAudioTracks().some(x => x.readyState === 'live') || !stream.getVideoTracks().some(x => x.readyState === 'live')) {
                throw Error('Both camera and microphone access are mandatory.');
            }
            if (ctx?.state === 'suspended') ctx.resume().catch(() => { });
            if (token !== generation) return;

            const maxQ = Math.max(3, Math.min(20, Number($('iv-qcount')?.value) || 5));
            const maxMs = 12 * 60 * 1000;
            const s = {
                progressOwner: window.PrepProgress?.owner(),
                startedAt: Date.now(),
                branch: b,
                type: t,
                pressure: t === 'pressure' ? $('iv-pressure').value : 'medium',
                size: Number($('iv-size').value),
                maxQuestions: maxQ,
                usedFallback: false,
                context,
                stream,
                audioContext: ctx,
                metrics: pptFreshMetrics(),
                gaze: [],
                posture: [],
                turns: [],
                avatarSlots: [],
                avatarRaf: 0,
                controller: new AbortController(),
                deadline: Date.now() + maxMs,
                phase: 'starting',
                ended: false
            };

            session = s;
            stream = null;
            ctx = null;
            AppState.isInterviewActive = true;
            $('iv-setup').hidden = true;
            $('iv-arena').hidden = false;
            $('iv-results').hidden = true;
            $('iv-video').srcObject = s.stream;
            $('iv-video').play().catch(()=>{});
            $('iv-voice-note').textContent = '';
            $('iv-mic-status').textContent = 'Microphone connected; waiting for your turn.';
            $('iv-gaze').textContent = 'Camera gaze: loading';
            $('iv-media').textContent = 'Loading local analysis models…';

            renderPanel(s);
            updateApiPill(s);
            s.endTimer = setTimeout(() => finish(s, 'Interview time complete'), maxMs);
            media(s);
            next(s);
        } catch (e) {
            if (token === generation) {
                if (session) { try { cleanup(session); } catch (_) { session=null; AppState.isInterviewActive=false; } }
                $('iv-arena').hidden=true; $('iv-setup').hidden=false; $('iv-results').hidden=true;
                $('iv-setup-status').textContent = 'Interview not started: ' + e.message;
            }
        } finally {
            if (stream) stream.getTracks().forEach(tr => tr.stop());
            if (ctx && ctx.state !== 'closed') ctx.close().catch(() => { });
            if (token === generation) {
                starting = false;
                button.disabled = false;
            }
        }
    }

    function cleanup(s) {
        s.ended = true;
        s.cloudRecording?.abort();
        $('iv-cloud-record').disabled = true;
        $('iv-retry-mic').disabled = true;
        clearInterval(s.cadenceTimer);
        if(s.utterance) {s.utterance.onend=s.utterance.onerror=s.utterance.onboundary=null;s.utterance=null;}
        if (s.avatarRaf && typeof cancelAnimationFrame === 'function') {
            try { cancelAnimationFrame(s.avatarRaf); } catch (e) { }
        }
        try { window.PrepAvatar?.cancel(); } catch (e) {}
        try { window.PrepVoiceTTSStop?.(); } catch (e) {}
        try { s.controller.abort(); } catch (e) {}
        clearTimeout(s.speechTimer);
        clearTimeout(s.endTimer);
        clearInterval(s.answerTimer);
        clearInterval(s.measureTimer);
        stopRecognition(s);
        try { speechSynthesis.cancel(); } catch (e) { }
        try { activeSpeaker(s, -1); } catch (e) {}
        try { s.face?.close(); } catch (e) { }
        try { s.pose?.close(); } catch (e) { }
        try { s.audioSource?.disconnect(); } catch (e) { }
        if (s.audioContext && s.audioContext.state !== 'closed') s.audioContext.close().catch(() => { });
        for (const track of s.stream?.getTracks() || []) { try { track.stop(); } catch(e) {} }
        drawEyes($('iv-video'),null,null);
        $('iv-video').srcObject = null;
        session = null;
        AppState.isInterviewActive = false;
    }

    function localReport(s, reason) {
        const words = s.turns.flatMap(t => t.answer.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []);
        const text = s.turns.map(t => t.answer).join(' ');
        const filler = (text.match(/\b(?:um+|uh+|erm+|hmm+|you know|I mean)\b/gi) || []).length;
        const seconds = s.turns.filter(t => t.answer).reduce((a, t) => a + t.seconds, 0);
        const g = s.gaze.length >= 10
            ? Math.round(100 * s.gaze.reduce((a, b) => a + b, 0) / s.gaze.length) + '% of ' + s.gaze.length + ' usable frames'
            : 'Unavailable (insufficient usable frames)';
        const tilt = s.posture.map(p => Math.min(p.tilt, 180 - p.tilt));
        const lean = s.posture.map(p => p.lean);
        const p = tilt.length >= 10
            ? `Median shoulder-line tilt ${Math.round(pptPercentile(tilt, 0.5))}°; torso lean in image plane ${Math.round(pptPercentile(lean, 0.5))}°. Based on ${tilt.length} usable frames.`
            : 'Unavailable (shoulders and hips must be visible; pose model required).';

        return `${reason}${s.usedFallback ? '\nNote: Curated branch-specific practice questions were used.' : ''}\nQuestions attempted: ${s.turns.length}; answered: ${s.turns.filter(t => t.answer).length}; skipped / unanswered: ${s.turns.filter(t => !t.answer).length}\nSpeaking pace: ${seconds >= 3 && words.length ? Math.round(words.length * 60 / seconds) + ' words/min (includes pauses)' : 'Unavailable'}\nFiller words detected in transcript: ${words.length ? filler : 'Unavailable'}\nCamera gaze estimate: ${g} (not calibrated eye contact)\nPosture: ${p}\n\n${pptDeliveryFeedback(pptSummarize(s.metrics))}\n\nPractice suggestions: ${filler > 3 ? 'Replace repeated filler words with a brief pause. ' : ''}Keep answers structured; describe your reasoning and use specific examples.\n\nTurn-by-turn summary:\n${s.turns.map((t, i) => `${i + 1}. ${t.question}\nAnswer: ${t.answer || '(no transcript)'} [${t.outcome}]`).join('\n\n')}`;
    }

    async function finish(s, reason, show = true) {
        if (!alive(s)) return;
        if (s.phase === 'listening' && s.question) {
            const answer = collectCurrentAnswer(s);
            s.turns.push({
                question: s.question,
                answer,
                outcome: answer ? 'interrupted' : 'timeout',
                seconds: Math.max(1, (performance.now() - s.answerStart) / 1000),
                voiced: s.answerSeconds
            });
        }

        try { cleanup(s); } catch(e) { console.warn('Interview media cleanup failed', e); session=null; AppState.isInterviewActive=false; }
        $('iv-arena').hidden = true;
        $('iv-setup').hidden = show;
        if (show) $('iv-setup-status').textContent = '';
        if (!show) return;

        const token = ++generation;
        $('iv-results').hidden = false;
        try { $('iv-local').textContent = localReport(s, reason); } catch(e) {
            $('iv-local').textContent = reason + '\nDelivery measurements unavailable.\n\n' + s.turns.map((t,i)=> (i+1)+'. '+t.question+'\nAnswer: '+(t.answer||'(no answer captured)')).join('\n\n');
        }
        $('iv-ai').textContent = 'Preparing final AI interview evaluation…';
        $('iv-results').scrollIntoView({behavior:'smooth'});
        let progressId;
        try { progressId = window.PrepProgress?.add(s.progressOwner, 'interview', {
            detail: s.branch + ' / ' + s.type,
            seconds: (Date.now() - s.startedAt) / 1000,
            count: s.turns.filter(t => t.answer).length,
            metrics: window.PrepProgress.sessionMetrics(
                s,
                s.turns.map(t => t.answer),
                s.turns.filter(t => t.answer).reduce((a, t) => a + t.seconds, 0)
            )
        }); } catch(e) { console.warn('Progress tracking unavailable'); }

        if (!s.turns.some(t => t.answer)) {
            $('iv-ai').textContent = 'Content score unavailable: no answers captured.';
            return;
        }
        const reportController = new AbortController();
        const reportDeadline = setTimeout(()=>reportController.abort(), 190000);
        try {
            const j = await request('report', {...data(s),review_version:1},reportController.signal);
            if (!Number.isFinite(j.score) || typeof j.feedback !== 'string' || !j.feedback.trim()) throw Error('AI returned an incomplete report.');
            try { window.PrepProgress?.score(s.progressOwner, progressId, j.score); } catch(e) {}
            if (token === generation) {
                $('iv-ai').textContent = `Overall Content Assessment: ${j.score}/100 (AI coaching estimate)\n${j.feedback}\n\n${window.PrepAnswerReview?.format(j.reviews)||'Per-answer review unavailable.'}`;
            }
        } catch (e) {
            if (token === generation) $('iv-ai').textContent = 'AI evaluation unavailable: '+(e.message||'Request failed')+'. Your captured answers remain above.';
        } finally {clearTimeout(reportDeadline);}
    }

    $('iv-restart').onclick = () => { generation++; $('iv-results').hidden = true; $('iv-setup').hidden = false; };
    $('iv-start').onclick = start;
    $('iv-retry-camera').onclick = () => {if(session && alive(session)) models(session);};
    $('iv-retry-mic').onclick = () => {
        const s=session; if(!s || !alive(s) || s.phase!=='listening' || s.cloudRecording) return;
        if(s.interim){appendVoiceSegment(s,s.interim);s.interim='';}
        stopRecognition(s);s.recFailures=0;
        s.audioContext?.resume().catch(()=>{});
        recognize(s);
    };
    $('iv-cloud-record').onclick = async () => {
        const s = session;
        if (!s || !alive(s) || s.phase !== 'listening' || s.cloudRecording || s.pressure === 'high') return;
        const button = $('iv-cloud-record');
        const controller = new AbortController();
        s.cloudRecording = controller;
        if(s.interim){appendVoiceSegment(s,s.interim);s.interim='';}
        stopRecognition(s);
        button.disabled = true;
        $('iv-retry-mic').disabled = true;
        $('iv-submit').disabled = true;
        $('iv-status').textContent = 'Whisper recording: speak for up to 20 seconds after confirming.';
        try {
            const text = await window.PrepSpeech.record(s.stream,{duration:20,signal:controller.signal});
            if (!alive(s) || s.phase !== 'listening' || controller.signal.aborted) return;
            if(text){appendVoiceSegment(s,text);s.heard=true;s.lastSpoken=performance.now();}
            $('iv-status').textContent = text ? 'Whisper transcript ready. Review it and finish your answer.' : 'No new transcript. You may record again or type.';
        } catch(e) {
            if(alive(s) && s.phase === 'listening') $('iv-status').textContent = e.message + ' You can type your answer.';
        } finally {
            if(s.cloudRecording === controller)s.cloudRecording=null;
            if(alive(s) && s.phase === 'listening'){button.disabled=false;$('iv-submit').disabled=false;$('iv-retry-mic').disabled=false;}
        }
    };
    $('iv-submit').onclick = () => { if (session) submit(session, 'answered'); };
    $('iv-skip').onclick = () => { if (session) submit(session, 'skipped'); };
    $('iv-end').onclick = () => { if (session) finish(session, 'Interview ended by user'); };

    // Preserve old global functions for other references; route interview controls cleanly.
    const oldNav = navigateTo;
    navigateTo = function (id) {
        if (id !== 'interview') {
            generation++;
            starting = false;
            $('iv-start').disabled = false;
            if (session) finish(session, 'Interview closed', false);
        }
        return oldNav(id);
    };

    const legacyEnd = endVoiceInterview;
    endVoiceInterview = function () {
        if (session) return finish(session, 'Interview ended');
        return legacyEnd();
    };
    startVoiceInterview = start;
    window.addEventListener('pagehide', () => {
        generation++;
        if (session) finish(session, 'Interview closed', false);
    });

    // Shared passive gaze badge in existing camera views; no change to their recording or scoring logic.
    let sharedFace = null, sharedLoading = false, sharedVideo = null, sharedLast = -1, sharedValues = [];
    const sharedIds = { ppt: 'ppt-camera', jam: 'jam-user-video' };

    function sharedBadge(v) {
        if (v.id === 'ppt-camera' && !v.parentElement.classList.contains('iv-camera-wrap')) {
            const wrap = document.createElement('div');
            wrap.className = 'iv-camera-wrap';
            wrap.style.cssText = 'position:relative;width:180px;max-width:100%;';
            v.before(wrap);
            wrap.append(v);
        }
        let badge = v.parentElement.querySelector('[data-iv-gaze]');
        if (!badge) {
            if (getComputedStyle(v.parentElement).position === 'static') v.parentElement.style.position = 'relative';
            badge = document.createElement('span');
            badge.className = 'iv-gaze';
            badge.dataset.ivGaze = '1';
            v.parentElement.append(badge);
        }
        return badge;
    }

    async function sharedModel() {
        if (sharedLoading || sharedFace) return;
        sharedLoading = true;
        try {
            const { FaceLandmarker, FilesetResolver } = await import(pptVisionRoot + '/vision_bundle.mjs');
            const wasm = await FilesetResolver.forVisionTasks(pptVisionRoot + '/wasm');
            const face = await FaceLandmarker.createFromOptions(wasm, { baseOptions: { modelAssetPath: pptFaceModel, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1 });
            if (!sharedVideo) face.close();
            else sharedFace = face;
        } catch (e) {
            if (sharedVideo) sharedBadge(sharedVideo).textContent = 'Camera gaze: model unavailable';
        } finally {
            sharedLoading = false;
        }
    }

    let sharedAttempt = null;
    setInterval(() => {
        const v = $(sharedIds[AppState.currentView]);
        const active = v && v.srcObject?.getVideoTracks?.().some(t => t.readyState === 'live' && t.enabled && !t.muted) && v.getClientRects().length && !document.hidden;
        if (!active) {
            if (sharedVideo) {
                const badge = sharedVideo.parentElement.querySelector('[data-iv-gaze]');
                if (badge) badge.hidden = true;
                sharedVideo = null;
                sharedAttempt = null;
                sharedFace?.close();
                sharedFace = null;
            }
            return;
        }
        if (v !== sharedVideo) {
            sharedVideo = v;
            sharedLast = -1;
            sharedValues = [];
            sharedAttempt = null;
        }
        const badge = sharedBadge(v);
        badge.hidden = false;
        if (!sharedFace) {
            if (sharedAttempt !== v) {
                sharedAttempt = v;
                badge.textContent = 'Camera gaze: loading';
                sharedModel();
            }
            return;
        }
        if (v.readyState < 2 || sharedLast === v.currentTime) return;
        sharedLast = v.currentTime;
        try {
            const l = sharedFace.detectForVideo(v, performance.now()).faceLandmarks?.[0], g = gazeSample(l);
            if (!l) { badge.textContent = 'Face not visible — center yourself'; sharedValues=[]; return; }
            if (g === null) { badge.textContent = 'Camera gaze: tracking uncertain'; return; }
            sharedValues.push(Number(g));
            if (sharedValues.length > 20) sharedValues.shift();
            badge.textContent = `Camera gaze est.: ${Math.round(100 * sharedValues.reduce((a, b) => a + b, 0) / sharedValues.length)}%`;
        } catch (e) {
            badge.textContent = 'Camera gaze: unavailable';
        }
    }, 350);
})();
