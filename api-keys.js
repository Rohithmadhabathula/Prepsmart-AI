/* Unified API Keys & AI Provider Configuration shared across PPT, Interview, GD, Resume, Voice, and Avatars. */
(() => {
    'use strict';

    const AI_KEY = 'prepsmart.ppt.ai.config.v1';
    const EL_KEY = 'prepsmart.elevenlabs.config.v1';
    const DID_KEY = 'prepsmart.did.config.v1';
    const AVATAR_REST_KEY = 'prepsmart.avatar.rest.v1';
    const JOBS_KEY = 'prepsmart.jobs.keys.v1';
    const IMG_KEY = 'prepsmart.ppt.image.keys.v1';
    const LEGACY_VOICE_KEY = 'prepsmart_dt_voice_settings';

    const VOICE_MAP = {
        aarav: 'pNInz6obpgDQGcFmaJgB',
        priya: '21m00Tcm4TlvDq8ikWAM',
        vikram: 'AZnzlk1XvdvUeBnXmlld',
        rahul: 'VR6AewLTigWG4xSOukaG',
        ananya: 'EXAVITQu4vr4xnSDxMaL',
        kavita: 'ThT5KcBeYPX3keUQqHPh'
    };

    let serverStatus = {
        ai: { configured: false, provider: 'none', model: '', env_configured: false, ollama_running: false, ollama_models: [] },
        elevenlabs: { configured: false },
        did: { configured: false, agents: [], api_key_configured: false },
        heygen: { configured: false },
        jobs: { jsearch: false, adzuna: false },
        images: { google: false, stock: false }
    };
    let activeAudio = null;
    let activeAudioUrl = null;
    let sharedAudioCtx = null;
    let activeSource = null;
    let activeLevelLoop = null;
    let activeLevelCb = null;

    function readJson(key, fallback) {
        try {
            const v = JSON.parse(localStorage.getItem(key) || 'null');
            return v && typeof v === 'object' ? v : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function getAIConfig() {
        const saved = readJson(AI_KEY, {});
        return {
            provider: typeof saved.provider === 'string' ? saved.provider : 'auto',
            model: typeof saved.model === 'string' ? saved.model : '',
            base_url: typeof saved.base_url === 'string' ? saved.base_url : '',
            api_key: typeof saved.api_key === 'string' ? saved.api_key : ''
        };
    }

    function setAIConfig(cfg) {
        const clean = {
            provider: String(cfg?.provider || 'auto'),
            model: String(cfg?.model || '').trim(),
            base_url: String(cfg?.base_url || '').trim(),
            api_key: String(cfg?.api_key || '').trim()
        };
        try { localStorage.setItem(AI_KEY, JSON.stringify(clean)); } catch (e) { }
        syncPPTSettingsUI(clean);
        refreshStatus();
        return clean;
    }

    function syncPPTSettingsUI(cfg) {
        const p = document.getElementById('ppt-provider-select');
        const m = document.getElementById('ppt-model-input');
        const b = document.getElementById('ppt-base-url-input');
        const k = document.getElementById('ppt-api-key-input');
        if (p) p.value = cfg.provider;
        if (m) m.value = cfg.model;
        if (b) b.value = cfg.base_url;
        if (k) k.value = cfg.api_key;
        if (typeof pptSyncProviderFields === 'function') pptSyncProviderFields();
        if (typeof pptRefreshAIStatus === 'function') pptRefreshAIStatus();
    }

    function getElevenLabsConfig() {
        const saved = readJson(EL_KEY, {});
        const legacySaved = readJson(LEGACY_VOICE_KEY, {});
        const appKey = typeof AppState !== 'undefined' ? (AppState.voiceSettings?.elevenlabsKey || '') : '';
        const resolved = String(saved.api_key || appKey || legacySaved.elevenlabsKey || '').trim();
        return {
            enabled: Boolean(saved.enabled || resolved),
            api_key: resolved,
            voice_id: String(saved.voice_id || '').trim()
        };
    }

    function setElevenLabsConfig(cfg) {
        const clean = {
            enabled: Boolean(cfg?.enabled || cfg?.api_key),
            api_key: String(cfg?.api_key || '').trim(),
            voice_id: String(cfg?.voice_id || '').trim()
        };
        try { localStorage.setItem(EL_KEY, JSON.stringify(clean)); } catch (e) { }
        if (typeof AppState !== 'undefined' && AppState.voiceSettings) {
            AppState.voiceSettings.elevenlabsKey = clean.api_key;
            if (clean.api_key) AppState.voiceSettings.engine = 'elevenlabs';
        }
        try {
            const legacy = readJson(LEGACY_VOICE_KEY, {});
            legacy.elevenlabsKey = clean.api_key;
            if (clean.api_key) legacy.engine = 'elevenlabs';
            localStorage.setItem(LEGACY_VOICE_KEY, JSON.stringify(legacy));
        } catch (e) { }
        refreshStatus();
        return clean;
    }

    function getAvatarKeys() {
        const saved = readJson(AVATAR_REST_KEY, {});
        return {
            did_api_key: String(saved.did_api_key || '').trim(),
            heygen_api_key: String(saved.heygen_api_key || '').trim(),
            heygen_avatar_id: String(saved.heygen_avatar_id || '').trim()
        };
    }

    function setAvatarKeys(cfg) {
        const clean = {
            did_api_key: String(cfg?.did_api_key || '').trim(),
            heygen_api_key: String(cfg?.heygen_api_key || '').trim(),
            heygen_avatar_id: String(cfg?.heygen_avatar_id || '').trim()
        };
        try { localStorage.setItem(AVATAR_REST_KEY, JSON.stringify(clean)); } catch (e) { }
        refreshStatus();
        return clean;
    }

    function getJobKeys() {
        const saved = readJson(JOBS_KEY, {});
        return {
            jsearch_key: String(saved.jsearch_key || '').trim(),
            adzuna_app_id: String(saved.adzuna_app_id || '').trim(),
            adzuna_app_key: String(saved.adzuna_app_key || '').trim()
        };
    }

    function setJobKeys(cfg) {
        const clean = {
            jsearch_key: String(cfg?.jsearch_key || '').trim(),
            adzuna_app_id: String(cfg?.adzuna_app_id || '').trim(),
            adzuna_app_key: String(cfg?.adzuna_app_key || '').trim()
        };
        try { localStorage.setItem(JOBS_KEY, JSON.stringify(clean)); } catch (e) { }
        refreshStatus();
        return clean;
    }

    function getImageKeys() {
        const saved = readJson(IMG_KEY, {});
        return {
            google_cse_key: String(saved.google_cse_key || '').trim(),
            google_cse_cx: String(saved.google_cse_cx || '').trim(),
            serpapi_key: String(saved.serpapi_key || '').trim(),
            pexels_key: String(saved.pexels_key || '').trim()
        };
    }

    function setImageKeys(cfg) {
        const clean = {
            google_cse_key: String(cfg?.google_cse_key || '').trim(),
            google_cse_cx: String(cfg?.google_cse_cx || '').trim(),
            serpapi_key: String(cfg?.serpapi_key || '').trim(),
            pexels_key: String(cfg?.pexels_key || '').trim()
        };
        try { localStorage.setItem(IMG_KEY, JSON.stringify(clean)); } catch (e) { }
        refreshStatus();
        return clean;
    }

    function getDidConfig() {
        const saved = readJson(DID_KEY, {});
        const agents = saved.agents && typeof saved.agents === 'object' ? saved.agents : {};
        return {
            clientKey: String(saved.clientKey || '').trim(),
            agents: {
                aarav: String(agents.aarav || '').trim(),
                priya: String(agents.priya || '').trim(),
                vikram: String(agents.vikram || '').trim(),
                ananya: String(agents.ananya || '').trim(),
                rahul: String(agents.rahul || '').trim(),
                kavita: String(agents.kavita || '').trim()
            }
        };
    }

    function setDidConfig(cfg) {
        const rawAgents = cfg?.agents || {};
        const clean = {
            clientKey: String(cfg?.clientKey || '').trim(),
            agents: {
                aarav: String(rawAgents.aarav || '').trim(),
                priya: String(rawAgents.priya || '').trim(),
                vikram: String(rawAgents.vikram || '').trim(),
                ananya: String(rawAgents.ananya || '').trim(),
                rahul: String(rawAgents.rahul || '').trim(),
                kavita: String(rawAgents.kavita || '').trim()
            }
        };
        try { localStorage.setItem(DID_KEY, JSON.stringify(clean)); } catch (e) { }
        refreshStatus();
        return clean;
    }

    function stopTTS() {
        if (activeLevelLoop) {
            if (typeof cancelAnimationFrame === 'function') {
                try { cancelAnimationFrame(activeLevelLoop.raf); } catch (e) { }
            }
            if (activeLevelLoop.timer) clearInterval(activeLevelLoop.timer);
            activeLevelLoop = null;
        }
        if (activeSource) {
            try { activeSource.disconnect(); } catch (e) { }
            activeSource = null;
        }
        if (activeLevelCb) {
            try { activeLevelCb(0); } catch (e) { }
            activeLevelCb = null;
        }
        if (activeAudio) {
            try { activeAudio.pause(); } catch (e) { }
            activeAudio.onended = null;
            activeAudio.onerror = null;
            activeAudio = null;
        }
        if (activeAudioUrl) {
            try { URL.revokeObjectURL(activeAudioUrl); } catch (e) { }
            activeAudioUrl = null;
        }
    }

    function attachAudioLevelMeter(audio, onLevel) {
        if (typeof onLevel !== 'function') return;
        activeLevelCb = onLevel;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
            try {
                if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
                if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => { });
                const analyser = sharedAudioCtx.createAnalyser();
                analyser.fftSize = 256;
                const src = sharedAudioCtx.createMediaElementSource(audio);
                src.connect(analyser);
                analyser.connect(sharedAudioCtx.destination);
                activeSource = src;
                const buf = new Uint8Array(analyser.fftSize);
                const state = { raf: 0, timer: null };
                const tick = () => {
                    if (activeAudio !== audio || audio.ended) return;
                    if (!audio.paused) {
                        analyser.getByteTimeDomainData(buf);
                        let sum = 0;
                        for (let i = 0; i < buf.length; i++) {
                            const v = (buf[i] - 128) / 128;
                            sum += v * v;
                        }
                        const rms = Math.sqrt(sum / buf.length);
                        const lvl = Math.max(0.06, Math.min(1, rms * 4.2));
                        onLevel(lvl);
                    }
                    if (typeof requestAnimationFrame === 'function') {
                        state.raf = requestAnimationFrame(tick);
                    }
                };
                if (typeof requestAnimationFrame === 'function') {
                    state.raf = requestAnimationFrame(tick);
                } else {
                    state.timer = setInterval(tick, 60);
                }
                activeLevelLoop = state;
                return;
            } catch (e) { }
        }
        let step = 0;
        const timer = setInterval(() => {
            if (activeAudio !== audio || audio.paused || audio.ended) {
                onLevel(0);
                return;
            }
            step += 0.55;
            const pulse = 0.25 + Math.abs(Math.sin(step) * Math.cos(step * 0.43)) * 0.65;
            onLevel(pulse);
        }, 70);
        activeLevelLoop = { raf: 0, timer };
    }

    function playElevenLabsTTS(text, persona = 'aarav', onDone = () => { }, onFallback = () => { }, onLevel = null) {
        const local = getElevenLabsConfig();
        const hasLocalKey = Boolean(local.api_key && local.api_key.length > 10);
        const hasServerKey = Boolean(serverStatus.elevenlabs?.configured);
        if (!hasLocalKey && !hasServerKey) return false;

        const cleanText = String(text || '').replace(/[*#_`~\[\]]/g, '').trim();
        if (!cleanText) return false;

        stopTTS();
        const voiceId = local.voice_id || VOICE_MAP[persona] || VOICE_MAP.aarav;
        const body = { text: cleanText.slice(0, 2900), voice_id: voiceId };
        if (hasLocalKey) body.api_key = local.api_key;

        fetch('/api/tts/elevenlabs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        })
            .then(r => {
                if (!r.ok) throw Error('TTS proxy failed');
                return r.blob();
            })
            .then(blob => {
                const url = URL.createObjectURL(blob);
                const audio = new Audio(url);
                activeAudio = audio;
                activeAudioUrl = url;
                attachAudioLevelMeter(audio, onLevel);
                audio.onended = () => { stopTTS(); onDone(); };
                audio.onerror = () => { stopTTS(); onFallback(); };
                audio.play().catch(() => { stopTTS(); onFallback(); });
            })
            .catch(() => { stopTTS(); onFallback(); });

        return true;
    }

    async function refreshStatus() {
        try {
            const res = await fetch('/api/keys/status', { cache: 'no-store' });
            const ct = res.headers.get('content-type') || '';
            if (res.ok && ct.includes('application/json')) {
                serverStatus = await res.json();
            }
        } catch (e) { }
        updateNavbarBadge();
        updateModalStatus();
        return serverStatus;
    }

    function effectiveAIReady() {
        const ui = getAIConfig();
        if (ui.provider !== 'auto') {
            if (ui.provider === 'ollama') return true;
            return Boolean(ui.api_key || (ui.provider === 'custom' && ui.base_url));
        }
        return Boolean(serverStatus.ai?.configured);
    }

    function updateNavbarBadge() {
        const badge = document.getElementById('api-keys-badge');
        if (!badge) return;
        const ready = effectiveAIReady();
        badge.textContent = ready ? 'AI Ready' : 'Setup Keys';
        badge.style.background = ready ? 'rgba(16,185,129,0.22)' : 'rgba(245,158,11,0.22)';
        badge.style.color = ready ? '#6ee7b7' : '#fcd34d';
    }

    function ensureModal() {
        if (document.getElementById('api-keys-modal')) return;
        const overlay = document.createElement('div');
        overlay.className = 'app-modal-overlay';
        overlay.id = 'api-keys-modal';
        overlay.style.display = 'none';
        overlay.innerHTML = `
        <div class="app-modal-box glass-panel" style="max-width:680px;max-height:90vh;overflow-y:auto;">
            <div class="modal-header">
                <h3><i class="fa-solid fa-key text-cyan"></i> API Keys &amp; AI Services</h3>
                <button type="button" class="modal-close-btn" id="ak-close-x"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="modal-body">
                <p class="modal-intro">Configure keys once here (or in your server <code>.env</code> file) to power <strong>AI PPT</strong>, <strong>Mock Interview</strong>, <strong>Group Discussion</strong>, <strong>ATS Resume</strong>, <strong>ElevenLabs Voice</strong>, and <strong>D-ID Avatars</strong>.</p>
                <div id="ak-status-row" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;"></div>

                <div class="glass-panel" style="padding:14px;margin-bottom:14px;">
                    <h4 style="margin-bottom:10px;"><i class="fa-solid fa-brain text-indigo"></i> 1. AI Language Model (PPT, Interview, GD, Resume)</h4>
                    <div class="form-group">
                        <label for="ak-provider">Provider</label>
                        <select id="ak-provider" class="form-input">
                            <option value="auto">Auto (Server .env / Local Ollama)</option>
                            <option value="gemini">Google Gemini</option>
                            <option value="groq">Groq</option>
                            <option value="openai">OpenAI</option>
                            <option value="openrouter">OpenRouter</option>
                            <option value="ollama">Ollama (Local)</option>
                            <option value="custom">Custom OpenAI-Compatible</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="ak-model">Model (Optional)</label>
                        <input id="ak-model" type="text" class="form-input" placeholder="Provider default (e.g. gemini-2.5-flash, qwen2.5:7b)">
                    </div>
                    <div class="form-group" id="ak-base-wrap">
                        <label for="ak-base">Base URL (Ollama / Custom)</label>
                        <input id="ak-base" type="url" class="form-input" placeholder="http://127.0.0.1:11434/v1">
                    </div>
                    <div class="form-group" id="ak-key-wrap">
                        <label for="ak-key">AI API Key</label>
                        <input id="ak-key" type="password" class="form-input" autocomplete="off" placeholder="Paste Gemini / Groq / OpenAI / OpenRouter key">
                    </div>
                </div>

                <div class="glass-panel" style="padding:14px;margin-bottom:14px;">
                    <h4 style="margin-bottom:10px;"><i class="fa-solid fa-volume-high text-emerald"></i> 2. ElevenLabs Neural Voice (Optional)</h4>
                    <div class="form-group">
                        <label for="ak-el-key">ElevenLabs API Key</label>
                        <input id="ak-el-key" type="password" class="form-input" autocomplete="off" placeholder="sk_... (leave blank to use free Indian en-IN browser voice or server .env)">
                    </div>
                </div>

                <div class="glass-panel" style="padding:14px;">
                    <h4 style="margin-bottom:8px;"><i class="fa-solid fa-video text-amber"></i> 3. Photorealistic Talking AI Avatars (D-ID or HeyGen)</h4>
                    <p class="modal-intro" style="font-size:12.5px;margin-bottom:10px;">For a real lip-synced talking video avatar, configure <strong>D-ID REST API Key</strong> (works automatically with panel portraits + ElevenLabs voice), <strong>HeyGen API Key</strong>, or <strong>D-ID Client Key + Agents</strong>.</p>
                    <div class="form-group">
                        <label for="ak-did-api-key">D-ID REST API Key (<code>DID_API_KEY</code> — recommended, 1 key only)</label>
                        <input id="ak-did-api-key" type="password" class="form-input" autocomplete="off" placeholder="email:secret or Basic token from studio.d-id.com">
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="ak-heygen-key">HeyGen API Key (Optional)</label>
                            <input id="ak-heygen-key" type="password" class="form-input" autocomplete="off" placeholder="HeyGen x-api-key">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="ak-heygen-avatar">HeyGen Avatar ID (Optional)</label>
                            <input id="ak-heygen-avatar" type="text" class="form-input" placeholder="Auto-pick or Wayne_20240711">
                        </div>
                    </div>
                    <details>
                        <summary style="cursor:pointer;font-size:12.5px;opacity:.85;margin-bottom:8px;">Advanced: D-ID Agents WebRTC Client Key &amp; Agent IDs</summary>
                        <div class="form-group">
                            <label for="ak-did-key">D-ID Origin-Restricted Client Key</label>
                            <input id="ak-did-key" type="password" class="form-input" autocomplete="off" placeholder="Client key (if using D-ID Agents SDK)">
                        </div>
                        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                            <input id="ak-did-aarav" type="text" class="form-input" placeholder="Aarav Agent ID">
                            <input id="ak-did-priya" type="text" class="form-input" placeholder="Priya Agent ID">
                            <input id="ak-did-vikram" type="text" class="form-input" placeholder="Vikram Agent ID">
                            <input id="ak-did-ananya" type="text" class="form-input" placeholder="Ananya Agent ID">
                            <input id="ak-did-rahul" type="text" class="form-input" placeholder="Rahul Agent ID">
                            <input id="ak-did-kavita" type="text" class="form-input" placeholder="Kavita Agent ID">
                        </div>
                    </details>
                </div>

                <div class="glass-panel" style="padding:14px;margin-top:14px;">
                    <h4 style="margin-bottom:8px;"><i class="fa-solid fa-briefcase text-cyan"></i> 4. Live Job Portals (Optional — Free Live Portals Work Without Keys)</h4>
                    <p class="modal-intro" style="font-size:12.5px;margin-bottom:10px;">LinkedIn Guest, The Muse, Remotive, Arbeitnow &amp; Jobicy run automatically without keys. Add JSearch (RapidAPI) to also aggregate live Naukri, Indeed &amp; Glassdoor feeds in-app.</p>
                    <div class="form-group">
                        <label for="ak-jsearch-key">JSearch / RapidAPI Key (Optional)</label>
                        <input id="ak-jsearch-key" type="password" class="form-input" autocomplete="off" placeholder="X-RapidAPI-Key from rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch">
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                        <input id="ak-adzuna-id" type="text" class="form-input" placeholder="Adzuna App ID (Optional)">
                        <input id="ak-adzuna-key" type="password" class="form-input" autocomplete="off" placeholder="Adzuna App Key (Optional)">
                    </div>
                </div>

                <div class="glass-panel" style="padding:14px;margin-top:14px;">
                    <h4 style="margin-bottom:8px;"><i class="fa-solid fa-images text-emerald"></i> 5. Google Images &amp; Stock Photos for PPT (Optional)</h4>
                    <p class="modal-intro" style="font-size:12.5px;margin-bottom:10px;">Uses public Google Images, Wikipedia &amp; Openverse automatically. Add a Google Custom Search (CSE) API Key + CX ID or SerpAPI / Pexels key for guaranteed high-accuracy Google Image selection per slide.</p>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:8px;">
                        <input id="ak-google-cse-key" type="password" class="form-input" autocomplete="off" placeholder="Google CSE API Key (Optional)">
                        <input id="ak-google-cse-cx" type="text" class="form-input" placeholder="Google Search Engine ID (cx)">
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
                        <input id="ak-serpapi-key" type="password" class="form-input" autocomplete="off" placeholder="SerpAPI Google Images Key (Optional)">
                        <input id="ak-pexels-key" type="password" class="form-input" autocomplete="off" placeholder="Pexels Stock API Key (Optional)">
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" id="ak-clear-btn">Clear Browser Keys</button>
                <button type="button" class="btn btn-secondary" id="ak-close-btn">Cancel</button>
                <button type="button" class="btn btn-primary btn-glow" id="ak-save-btn"><i class="fa-solid fa-floppy-disk"></i> Save &amp; Apply All Keys</button>
            </div>
        </div>`;
        document.body.appendChild(overlay);

        overlay.querySelector('#ak-close-x').onclick = closeModal;
        overlay.querySelector('#ak-close-btn').onclick = closeModal;
        overlay.querySelector('#ak-provider').onchange = syncModalFields;
        overlay.querySelector('#ak-save-btn').onclick = saveFromModal;
        overlay.querySelector('#ak-clear-btn').onclick = clearFromModal;
    }

    function syncModalFields() {
        const p = document.getElementById('ak-provider')?.value || 'auto';
        const bw = document.getElementById('ak-base-wrap');
        const kw = document.getElementById('ak-key-wrap');
        if (bw) bw.hidden = !['ollama', 'custom'].includes(p);
        if (kw) kw.hidden = ['auto', 'ollama'].includes(p);
    }

    function updateModalStatus() {
        const row = document.getElementById('ak-status-row');
        if (!row) return;
        const aiOk = effectiveAIReady();
        const elOk = Boolean(getElevenLabsConfig().api_key || serverStatus.elevenlabs?.configured);
        const didLocal = getDidConfig();
        const restAv = getAvatarKeys();
        const didAgentOk = Boolean((didLocal.clientKey && Object.values(didLocal.agents).some(Boolean)) || (serverStatus.did?.configured && serverStatus.did?.agents?.length));
        const didTalkOk = Boolean(restAv.did_api_key || serverStatus.did?.api_key_configured);
        const heygenOk = Boolean(restAv.heygen_api_key || serverStatus.heygen?.configured);
        const avOk = didAgentOk || didTalkOk || heygenOk;
        const avText = didAgentOk ? 'D-ID Live Agents' : (didTalkOk ? 'D-ID Talks Video' : (heygenOk ? 'HeyGen Video' : 'Voice Portrait'));
        const jobKeys = getJobKeys();
        const jobsProOk = Boolean(jobKeys.jsearch_key || (jobKeys.adzuna_app_id && jobKeys.adzuna_app_key) || serverStatus.jobs?.jsearch || serverStatus.jobs?.adzuna);
        const imgKeys = getImageKeys();
        const gImgOk = Boolean((imgKeys.google_cse_key && imgKeys.google_cse_cx) || imgKeys.serpapi_key || imgKeys.pexels_key || serverStatus.images?.google || serverStatus.images?.stock);

        const mkPill = (label, ok, detail) => {
            const s = document.createElement('span');
            s.className = 'ppt-ai-badge ' + (ok ? 'is-ready' : 'is-offline');
            s.textContent = `${label}: ${detail}`;
            return s;
        };
        const aiCfg = getAIConfig();
        const aiText = aiOk
            ? (aiCfg.provider === 'auto' ? `${serverStatus.ai.provider} (${serverStatus.ai.model})` : `${aiCfg.provider}`)
            : 'Not Connected';
        row.replaceChildren(
            mkPill('AI Model', aiOk, aiText),
            mkPill('ElevenLabs', elOk, elOk ? 'Active' : 'Fallback Voice'),
            mkPill('Talking Avatar', avOk, avText),
            mkPill('Job Feeds', true, jobsProOk ? 'LinkedIn + Naukri/Indeed API' : 'Free Live Portals'),
            mkPill('PPT Images', true, gImgOk ? 'Google / Stock API Active' : 'Public Google & Wiki')
        );
    }

    function openModal() {
        ensureModal();
        const ai = getAIConfig();
        const el = getElevenLabsConfig();
        const did = getDidConfig();
        const restAv = getAvatarKeys();
        const jk = getJobKeys();
        const imk = getImageKeys();
        document.getElementById('ak-provider').value = ai.provider;
        document.getElementById('ak-model').value = ai.model;
        document.getElementById('ak-base').value = ai.base_url;
        document.getElementById('ak-key').value = ai.api_key;
        document.getElementById('ak-el-key').value = el.api_key;
        document.getElementById('ak-did-api-key').value = restAv.did_api_key;
        document.getElementById('ak-heygen-key').value = restAv.heygen_api_key;
        document.getElementById('ak-heygen-avatar').value = restAv.heygen_avatar_id;
        document.getElementById('ak-jsearch-key').value = jk.jsearch_key;
        document.getElementById('ak-adzuna-id').value = jk.adzuna_app_id;
        document.getElementById('ak-adzuna-key').value = jk.adzuna_app_key;
        document.getElementById('ak-google-cse-key').value = imk.google_cse_key;
        document.getElementById('ak-google-cse-cx').value = imk.google_cse_cx;
        document.getElementById('ak-serpapi-key').value = imk.serpapi_key;
        document.getElementById('ak-pexels-key').value = imk.pexels_key;
        document.getElementById('ak-did-key').value = did.clientKey;
        for (const name of Object.keys(did.agents)) {
            document.getElementById('ak-did-' + name).value = did.agents[name];
        }
        syncModalFields();
        updateModalStatus();
        document.getElementById('api-keys-modal').style.display = 'flex';
        refreshStatus();
    }

    function closeModal() {
        const m = document.getElementById('api-keys-modal');
        if (m) m.style.display = 'none';
    }

    function saveFromModal() {
        setAIConfig({
            provider: document.getElementById('ak-provider').value,
            model: document.getElementById('ak-model').value,
            base_url: document.getElementById('ak-base').value,
            api_key: document.getElementById('ak-key').value
        });
        setElevenLabsConfig({
            api_key: document.getElementById('ak-el-key').value
        });
        setAvatarKeys({
            did_api_key: document.getElementById('ak-did-api-key').value,
            heygen_api_key: document.getElementById('ak-heygen-key').value,
            heygen_avatar_id: document.getElementById('ak-heygen-avatar').value
        });
        setJobKeys({
            jsearch_key: document.getElementById('ak-jsearch-key').value,
            adzuna_app_id: document.getElementById('ak-adzuna-id').value,
            adzuna_app_key: document.getElementById('ak-adzuna-key').value
        });
        setImageKeys({
            google_cse_key: document.getElementById('ak-google-cse-key').value,
            google_cse_cx: document.getElementById('ak-google-cse-cx').value,
            serpapi_key: document.getElementById('ak-serpapi-key').value,
            pexels_key: document.getElementById('ak-pexels-key').value
        });
        setDidConfig({
            clientKey: document.getElementById('ak-did-key').value,
            agents: {
                aarav: document.getElementById('ak-did-aarav').value,
                priya: document.getElementById('ak-did-priya').value,
                vikram: document.getElementById('ak-did-vikram').value,
                ananya: document.getElementById('ak-did-ananya').value,
                rahul: document.getElementById('ak-did-rahul').value,
                kavita: document.getElementById('ak-did-kavita').value
            }
        });
        closeModal();
        if (typeof showToast === 'function') showToast('API keys & AI settings saved.', 'success');
    }

    function clearFromModal() {
        try {
            localStorage.removeItem(AI_KEY);
            localStorage.removeItem(EL_KEY);
            localStorage.removeItem(DID_KEY);
            localStorage.removeItem(AVATAR_REST_KEY);
            localStorage.removeItem(JOBS_KEY);
            localStorage.removeItem(IMG_KEY);
        } catch (e) { }
        syncPPTSettingsUI(getAIConfig());
        openModal();
        if (typeof showToast === 'function') showToast('Cleared browser-saved API keys.', 'info');
    }

    if (typeof window.stopAllSpeech === 'function') {
        const origStopAll = window.stopAllSpeech;
        window.stopAllSpeech = function () {
            stopTTS();
            return origStopAll.apply(this, arguments);
        };
    }

    // Upgrade universal speakText path so server-configured ELEVENLABS_API_KEY also works in GD, JAM & PPT.
    if (typeof window.speakText === 'function') {
        const origSpeakText = window.speakText;
        window.speakText = function (text, onCompleteCallback = null, personaOverride = null) {
            const persona = personaOverride || (typeof AppState !== 'undefined' ? AppState.interviewPersona : 'aarav') || 'aarav';
            if (playElevenLabsTTS(text, persona, () => { if (onCompleteCallback) onCompleteCallback(); }, () => origSpeakText(text, onCompleteCallback, personaOverride))) {
                return;
            }
            return origSpeakText.apply(this, arguments);
        };
    }

    if (typeof window.saveVoiceSettings === 'function') {
        const origSaveVoice = window.saveVoiceSettings;
        window.saveVoiceSettings = function () {
            const r = origSaveVoice.apply(this, arguments);
            if (typeof AppState !== 'undefined' && AppState.voiceSettings) {
                setElevenLabsConfig({ api_key: AppState.voiceSettings.elevenlabsKey || '' });
            }
            return r;
        };
    }

    window.PrepAIConfig = {
        get: getAIConfig,
        set: setAIConfig,
        getElevenLabs: getElevenLabsConfig,
        setElevenLabs: setElevenLabsConfig,
        getDidConfig,
        setDidConfig,
        getAvatarKeys,
        setAvatarKeys,
        getJobKeys,
        setJobKeys,
        getImageKeys,
        setImageKeys,
        getStatus: () => serverStatus,
        refreshStatus
    };
    window.PrepVoiceTTS = playElevenLabsTTS;
    window.PrepVoiceTTSStop = stopTTS;
    window.openAPIKeysModal = openModal;
    window.closeAPIKeysModal = closeModal;

    document.addEventListener('DOMContentLoaded', refreshStatus);
    refreshStatus();
})();
