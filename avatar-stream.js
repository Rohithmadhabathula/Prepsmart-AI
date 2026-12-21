/* Multi-engine Photorealistic Talking AI Avatar Renderer
   Supports:
   1. D-ID Agents WebRTC SDK (DID_CLIENT_KEY + Agent ID)
   2. HeyGen Interactive Streaming Avatar SDK (HEYGEN_API_KEY)
   3. D-ID Talks REST HD Video (DID_API_KEY + optional ElevenLabs audio)
   Only supplied speaking text is sent; candidate webcam/mic are never published. */
(() => {
    'use strict';

    const DID_SDK_URL = 'https://cdn.jsdelivr.net/npm/@d-id/client-sdk@3.0.9/+esm';
    const HEYGEN_SDK_URL = 'https://esm.sh/@heygen/streaming-avatar';

    let settings = null;
    let didSdkPromise = null;
    let heygenSdkPromise = null;
    let current = null;
    let didBillingBlocked = false;

    let configVersion = 0;
    function refreshConfig() {
        const version = ++configVersion;
        return fetch('/api/avatar/config', { cache: 'no-store', credentials: 'same-origin' })
            .then(r => (r.ok ? r.json() : null))
            .then(c => { if (version === configVersion) settings = c; })
            .catch(() => { if (version === configVersion) settings = null; });
    }
    function clearConfig() { ++configVersion; settings = null; didBillingBlocked = false; cancel(); }
    refreshConfig();

    function loadDidSDK() {
        if (!didSdkPromise) {
            didSdkPromise = import(DID_SDK_URL).catch(e => { didSdkPromise = null; throw e; });
        }
        return didSdkPromise;
    }

    function loadHeygenSDK() {
        if (!heygenSdkPromise) {
            heygenSdkPromise = import(HEYGEN_SDK_URL).catch(e => { heygenSdkPromise = null; throw e; });
        }
        return heygenSdkPromise;
    }

    function getMergedConfig() {
        const srv = settings || {};
        const serverMode = window.PrepServerAuth?.mode?.() === 'server';
        const localDid = serverMode ? null : window.PrepAIConfig?.getDidConfig?.();
        const localRest = serverMode ? null : window.PrepAIConfig?.getAvatarKeys?.();
        const agents = Object.assign({}, srv.agents || {}, localDid?.agents || {});
        return {
            clientKey: localDid?.clientKey || srv.clientKey || '',
            agents,
            didApiKey: localRest?.did_api_key || '',
            hasDidApiKey: Boolean(localRest?.did_api_key || srv.hasDidApiKey),
            heygenApiKey: localRest?.heygen_api_key || '',
            hasHeygenKey: Boolean(localRest?.heygen_api_key || srv.hasHeygenKey),
            heygenAvatarId: localRest?.heygen_avatar_id || '',
            heygenAvatars: srv.heygenAvatars || {}
        };
    }

    function resolveAgentId(cfg, persona) {
        if (!cfg?.agents) return '';
        if (cfg.agents[persona]) return cfg.agents[persona];
        for (const v of Object.values(cfg.agents)) {
            if (v && String(v).trim()) return String(v).trim();
        }
        return '';
    }

    function hasVideoProvider(persona = 'aarav') {
        const cfg = getMergedConfig();
        return Boolean(
            (cfg.clientKey && resolveAgentId(cfg, persona)) ||
            cfg.hasDidApiKey ||
            cfg.hasHeygenKey
        );
    }

    function getEngineLabel(persona = 'aarav') {
        const cfg = getMergedConfig();
        if (cfg.clientKey && resolveAgentId(cfg, persona)) return 'D-ID Live WebRTC';
        if (cfg.hasHeygenKey) return 'HeyGen Live Video';
        if (cfg.hasDidApiKey) return 'D-ID Talks HD Video';
        return 'Standard Portrait';
    }

    function disconnectDid(manager) {
        if (manager) Promise.resolve().then(() => manager.disconnect?.()).catch(() => { });
    }

    function stopHeygen(avatar) {
        if (avatar) Promise.resolve().then(() => avatar.stopAvatar?.()).catch(() => { });
    }

    function release(job) {
        clearTimeout(job.timer);
        try { job.abortController?.abort(); } catch (e) { }
        try { job.video.pause?.(); } catch (e) { }
        job.video.srcObject = null;
        if (job.video.src) {
            try { job.video.removeAttribute?.('src'); } catch (e) { }
            job.video.src = '';
        }
        job.video.onplaying = null;
        job.video.onended = null;
        job.video.onerror = null;
        job.video.remove?.();
        if (job.portrait) job.portrait.style.display = job.oldDisplay;
        disconnectDid(job.manager);
        stopHeygen(job.heygen);
        if (current === job) current = null;
    }

    function cancel() {
        if (current) {
            const job = current;
            job.closed = true;
            release(job);
        }
    }

    function play({ text, persona = 'aarav', host, valid = () => true, onDone = () => { }, onFallback = () => { }, status = () => { } }) {
        const clean = String(text || '').trim();
        if (!host || clean.length < 3) return false;
        const cfg = getMergedConfig();
        const agentId = resolveAgentId(cfg, persona);
        const useDidAgent = Boolean(cfg.clientKey && agentId);
        const useHeygen = !useDidAgent && cfg.hasHeygenKey;
        const useDidTalks = !useDidAgent && !useHeygen && cfg.hasDidApiKey && !didBillingBlocked;
        if (!useDidAgent && !useHeygen && cfg.hasDidApiKey && didBillingBlocked) status('D-ID billing unavailable — using audio voice');

        if (!useDidAgent && !useHeygen && !useDidTalks) return false;

        cancel();

        const stage = host.querySelector('.iv-avatar-stage') || host;
        const insideStage = stage !== host || String(host.className || '').includes('iv-avatar-stage');
        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = false;
        video.className = 'ps-avatar-stream';
        video.setAttribute('aria-label', 'AI talking video avatar');
        video.style.cssText = insideStage
            ? 'display:none;position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:none;background:#08101d;border-radius:10px;z-index:4;'
            : 'display:none;width:100%;height:100%;max-height:320px;object-fit:cover;transform:none;background:#08101d;border-radius:10px;';
        stage.prepend(video);

        const portrait = stage.querySelector('canvas.iv-avatar-canvas, img.iv-avatar-img, :scope > img');
        const job = {
            video,
            manager: null,
            heygen: null,
            abortController: typeof AbortController === 'function' ? new AbortController() : null,
            closed: false,
            started: false,
            sent: false,
            stream: null,
            timer: null,
            portrait,
            oldDisplay: portrait?.style.display || ''
        };
        current = job;

        const live = () => !job.closed && current === job && valid();

        function revealVideo(labelText, maxWaitMs) {
            job.started = true;
            video.style.display = 'block';
            if (job.portrait) job.portrait.style.display = 'none';
            status(labelText);
            watchdog(maxWaitMs);
        }

        function settle(success, msg = '') {
            if (job.closed) return;
            const notify = live();
            job.closed = true;
            release(job);
            if (!notify) return;
            if (success) {
                status('AI avatar finished speaking');
                onDone();
            } else {
                status(msg || 'Cloud video avatar unavailable — playing audio voice');
                onFallback();
            }
        }

        function watchdog(ms) {
            clearTimeout(job.timer);
            job.timer = setTimeout(() => settle(false), ms);
        }

        if (useDidAgent) {
            status('Connecting live D-ID avatar…');
            watchdog(18000);
            (async () => {
                try {
                    const sdk = await loadDidSDK();
                    if (!live()) { if (!job.closed) { job.closed = true; release(job); } return; }
                    const manager = await sdk.createAgentManager(agentId, {
                        auth: { type: 'key', clientKey: cfg.clientKey },
                        analytics: { enabled: false },
                        callbacks: {
                            onSrcObjectReady(stream) {
                                if (!live()) return;
                                job.stream = stream;
                                if (job.started) video.srcObject = stream;
                            },
                            onVideoStateChange(state) {
                                if (!live() || !job.sent) return;
                                if (state === 'START' && !job.started) {
                                    video.srcObject = job.stream;
                                    revealVideo('Live D-ID avatar speaking', Math.min(120000, Math.max(15000, clean.length * 180)));
                                    video.play?.().catch(() => settle(false));
                                } else if (state === 'STOP' && job.started) {
                                    settle(true);
                                }
                            },
                            onConnectionStateChange(state) {
                                if (['fail', 'closed', 'disconnected'].includes(state) && live()) settle(false);
                            },
                            onError() { if (live()) settle(false); }
                        }
                    });
                    if (!live()) { disconnectDid(manager); return; }
                    job.manager = manager;
                    await manager.connect();
                    if (!live()) { disconnectDid(manager); return; }
                    job.sent = true;
                    watchdog(18000);
                    await manager.speak({ type: 'text', input: clean });
                } catch (e) {
                    settle(false);
                }
            })();
            return true;
        }

        if (useHeygen) {
            status('Starting HeyGen live talking avatar…');
            watchdog(22000);
            (async () => {
                try {
                    const tokenRes = await fetch('/api/avatar/heygen-token', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal: job.abortController?.signal,
                        body: JSON.stringify({
                            persona,
                            api_key: cfg.heygenApiKey || undefined,
                            avatar_id: cfg.heygenAvatars?.[persona] || cfg.heygenAvatarId || undefined
                        })
                    });
                    const tokenData = await tokenRes.json();
                    if (!tokenRes.ok || !tokenData.token) throw Error(tokenData.error || 'HeyGen token error');
                    if (!live()) return;

                    const mod = await loadHeygenSDK();
                    if (!live()) return;
                    const StreamingAvatar = mod.default || mod.StreamingAvatar;
                    const StreamingEvents = mod.StreamingEvents || {
                        STREAM_READY: 'stream_ready',
                        AVATAR_STOP_TALKING: 'avatar_stop_talking',
                        STREAM_DISCONNECTED: 'stream_disconnected'
                    };
                    const TaskType = mod.TaskType || { REPEAT: 'repeat' };
                    const TaskMode = mod.TaskMode || { SYNC: 'sync' };

                    const avatar = new StreamingAvatar({ token: tokenData.token });
                    job.heygen = avatar;

                    avatar.on(StreamingEvents.STREAM_READY, event => {
                        if (!live()) return;
                        video.srcObject = event.detail;
                        revealVideo('Live HeyGen avatar speaking', Math.min(120000, Math.max(20000, clean.length * 180)));
                        video.play?.().catch(() => settle(false));
                    });
                    avatar.on(StreamingEvents.AVATAR_STOP_TALKING, () => {
                        if (live() && job.sent) settle(true);
                    });
                    avatar.on(StreamingEvents.STREAM_DISCONNECTED, () => {
                        if (live()) settle(false);
                    });

                    await avatar.createStartAvatar({
                        quality: 'high',
                        avatarName: tokenData.avatar_id
                    });
                    if (!live()) { stopHeygen(avatar); return; }
                    job.sent = true;
                    await avatar.speak({
                        text: clean.slice(0, 2000),
                        task_type: TaskType.REPEAT,
                        taskMode: TaskMode.SYNC
                    });
                } catch (e) {
                    settle(false, e?.message);
                }
            })();
            return true;
        }

        // Priority 3: D-ID Talks REST HD Video (DID_API_KEY + auto portrait upload + optional ElevenLabs audio)
        status('Generating HD talking avatar video…');
        watchdog(25000);
        (async () => {
            try {
                const elKey = window.PrepAIConfig?.getElevenLabs?.()?.api_key || '';
                const res = await fetch('/api/avatar/talk', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: job.abortController?.signal,
                    body: JSON.stringify({
                        text: clean.slice(0, 2400),
                        persona,
                        api_key: cfg.didApiKey || undefined,
                        elevenlabs_key: elKey || undefined
                    })
                });
                const payload = await res.json();
                if (res.status === 402 || /HTTP\s*402|payment required/i.test(String(payload.error || ''))) {
                    didBillingBlocked = true;
                    throw Error('D-ID billing or credits unavailable — using audio voice. Contact the administrator.');
                }
                if (!res.ok || !payload.video_url) throw Error(payload.error || 'D-ID video failed');
                if (!live()) return;

                video.src = payload.video_url;
                video.onplaying = () => {
                    if (!live() || job.started) return;
                    revealVideo('Real AI avatar speaking', Math.min(120000, Math.max(15000, clean.length * 180)));
                };
                video.onended = () => { if (live()) settle(true); };
                video.onerror = () => { if (live()) settle(false); };
                revealVideo('Playing D-ID talking avatar', Math.min(120000, Math.max(18000, clean.length * 180)));
                video.play?.().catch(() => settle(false));
            } catch (e) {
                settle(false, e?.message);
            }
        })();
        return true;
    }

    window.PrepAvatar = { play, cancel, hasVideoProvider, getEngineLabel, refreshConfig, clearConfig };
    window.addEventListener('pagehide', cancel);

    // Reuse existing universal speech path across GD, JAM, and PPT narration
    if (typeof speakText === 'function' && typeof stopAllSpeech === 'function' && typeof navigateTo === 'function') {
        const originalSpeak = speakText;
        const originalStop = stopAllSpeech;
        const originalNavigate = navigateTo;

        stopAllSpeech = function () {
            cancel();
            return originalStop.apply(this, arguments);
        };
        navigateTo = function (id) {
            if (typeof AppState !== 'undefined' && id !== AppState.currentView) cancel();
            return originalNavigate.apply(this, arguments);
        };

        function addStatus(host) {
            let el = host.querySelector(':scope > .ps-avatar-status');
            if (!el) {
                el = document.createElement('small');
                el.className = 'ps-avatar-status';
                el.setAttribute('role', 'status');
                el.style.cssText = 'display:block;font-size:12px;opacity:.85;';
                host.append(el);
            }
            return el;
        }

        speakText = function (text, callback = null, personaOverride = null) {
            const view = AppState.currentView;
            let persona = personaOverride || 'aarav';
            let host = null;
            if (view === 'gd' && AppState.isGDActive) {
                host = document.querySelector('#peer-' + persona + ' .peer-photo-wrapper') || document.querySelector('#view-gd .gd-peers-row');
            } else if (view === 'jam' && AppState.isJAMActive) {
                persona = 'kavita';
                host = document.querySelector('#view-jam .jam-coach-photo-wrap');
            } else if (view === 'ppt') {
                persona = 'aarav';
                host = AppState.isPresentationActive
                    ? document.getElementById('presentation-modal')?.querySelector('.pres-footer')
                    : document.getElementById('ppt-training');
            }
            if (!host || !hasVideoProvider(persona)) {
                cancel();
                return originalSpeak.apply(this, arguments);
            }
            originalStop();
            cancel();
            const clean = String(text || '').replace(/[*#_`~\[\]]/g, '').trim();
            const label = addStatus(host);
            const valid = () => AppState.currentView === view && (view !== 'gd' || AppState.isGDActive) && (view !== 'jam' || AppState.isJAMActive);
            if (!play({
                text: clean,
                persona,
                host,
                valid,
                status: t => { label.textContent = t; },
                onDone: () => { if (callback) callback(); },
                onFallback: () => originalSpeak.call(this, text, callback, personaOverride)
            })) {
                return originalSpeak.apply(this, arguments);
            }
        };
    }
})();
