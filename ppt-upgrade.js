/* Isolated PPT module upgrade. Existing interview/GD/JAM modules are untouched. */
const pptThemes = {
    'obsidian-aurora': {
        name: 'Aurora Executive',
        tag: 'Dark Glass & Neon',
        bg: '060b19', bg2: '101b36', card: '121d38', cardBorder: '263a63',
        accent: '22d3ee', accent2: '818cf8', fg: 'f8fafc', muted: '94a3b8',
        light: false, font: 'Calibri', pattern: 'aurora'
    },
    'swiss-editorial': {
        name: 'Swiss Editorial',
        tag: 'Warm Paper & Vermilion',
        bg: 'f7f4ed', bg2: 'ece6da', card: 'ffffff', cardBorder: 'd6cfc2',
        accent: 'd9381e', accent2: '1e293b', fg: '141820', muted: '475569',
        light: true, font: 'Georgia', pattern: 'editorial'
    },
    'royal-midnight': {
        name: 'Midnight Gold',
        tag: 'Navy & Champagne',
        bg: '0a1128', bg2: '142147', card: '15224a', cardBorder: '9c7d32',
        accent: 'e5b84b', accent2: '60a5fa', fg: 'f8fafc', muted: 'cbd5e1',
        light: false, font: 'Georgia', pattern: 'luxury'
    },
    'nordic-slate': {
        name: 'Nordic Frost',
        tag: 'Crisp Ice & Cobalt',
        bg: 'eef4fb', bg2: 'dce8f7', card: 'ffffff', cardBorder: 'cbd5e1',
        accent: '1d4ed8', accent2: '0ea5e9', fg: '0f172a', muted: '475569',
        light: true, font: 'Calibri', pattern: 'frost'
    },
    'cyber-grid': {
        name: 'Tech Blueprint',
        tag: 'Matrix & Mint',
        bg: '07141e', bg2: '0d2638', card: '0d2536', cardBorder: '164e63',
        accent: '06b6d4', accent2: '34d399', fg: 'ecfeff', muted: '94a3b8',
        light: false, font: 'Calibri', pattern: 'blueprint'
    },
    'terracotta-studio': {
        name: 'Terracotta Studio',
        tag: 'Sand & Botanical',
        bg: 'f6efe6', bg2: 'ebe0d0', card: 'fffbf5', cardBorder: 'decbb4',
        accent: 'c2593f', accent2: '1e4d3b', fg: '1f2937', muted: '6b7280',
        light: true, font: 'Georgia', pattern: 'organic'
    },
    'crimson-obsidian': {
        name: 'Keynote Noir',
        tag: 'Carbon & Ruby',
        bg: '0b0b10', bg2: '181824', card: '181824', cardBorder: '3f2433',
        accent: 'f43f5e', accent2: 'fb923c', fg: 'fafafa', muted: 'a1a1aa',
        light: false, font: 'Calibri', pattern: 'noir'
    },
    'botanical-emerald': {
        name: 'Emerald Impact',
        tag: 'Forest & Mint',
        bg: '052922', bg2: '0a3e33', card: '0a3d32', cardBorder: '166552',
        accent: '34d399', accent2: 'fde68a', fg: 'ecfdf5', muted: 'a7f3d0',
        light: false, font: 'Calibri', pattern: 'botanical'
    }
};

const pptThemeAliases = {
    cyber: 'obsidian-aurora',
    indigo: 'royal-midnight',
    emerald: 'botanical-emerald',
    minimal: 'swiss-editorial',
    sunset: 'crimson-obsidian'
};

const pptPalettes = Object.fromEntries(
    Object.entries(pptThemes).map(([k, t]) => [k, [t.bg, t.card, t.accent, t.fg]])
);
for (const [alias, target] of Object.entries(pptThemeAliases)) {
    pptPalettes[alias] = pptPalettes[target];
}

const pptProviderMeta = {
    auto: { modelPlaceholder: 'Auto (Server .env / Local Ollama)', needsKey: false, needsBase: false },
    gemini: { modelPlaceholder: 'gemini-2.5-flash', needsKey: true, needsBase: false },
    groq: { modelPlaceholder: 'openai/gpt-oss-120b', needsKey: true, needsBase: false },
    openai: { modelPlaceholder: 'gpt-4o-mini', needsKey: true, needsBase: false },
    openrouter: { modelPlaceholder: 'openai/gpt-oss-120b:free', needsKey: true, needsBase: false },
    ollama: { modelPlaceholder: 'qwen2.5:7b', needsKey: false, needsBase: true, basePlaceholder: 'http://127.0.0.1:11434/v1' },
    custom: { modelPlaceholder: 'Model ID', needsKey: true, needsBase: true, basePlaceholder: 'https://your-endpoint/v1' }
};

const pptEl = id => document.getElementById(id);
const pptAIConfigStorageKey = 'prepsmart.ppt.ai.config.v1';
let pptTheme = 'obsidian-aurora', pptMock = null, pptCoaching = false, pptThemeGraphicTimer = null;

function pptResolveTheme(key) {
    if (pptThemes[key]) return key;
    if (pptThemeAliases[key]) return pptThemeAliases[key];
    return 'obsidian-aurora';
}

function pptGetThemeSpec(key = pptTheme) {
    return pptThemes[pptResolveTheme(key)];
}

function pptDecodeEntities(str) {
    const text = String(str ?? '');
    if (!/[&][a-z#0-9]+;/i.test(text)) return text;
    const t = document.createElement('textarea');
    t.innerHTML = text;
    return t.value;
}

function pptSafeImageSrc(src) {
    if (typeof src !== 'string') return '';
    const trimmed = src.trim();
    if (/^data:image\/(?:png|jpeg|jpg|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
        return trimmed.replace(/\s+/g, '');
    }
    if (/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
        return trimmed;
    }
    return '';
}

function pptRenderThemeGrid() {
    const grid = pptEl('ppt-theme-grid');
    if (!grid) return;
    grid.replaceChildren();
    for (const [key, t] of Object.entries(pptThemes)) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'ppt-theme-card' + (key === pptTheme ? ' active' : '');
        card.dataset.theme = key;
        card.setAttribute('role', 'radio');
        card.setAttribute('aria-checked', key === pptTheme ? 'true' : 'false');

        const mini = document.createElement('span');
        mini.className = 'ppt-theme-mini';
        mini.style.background = `linear-gradient(135deg, #${t.bg}, #${t.bg2})`;
        const bar = document.createElement('span');
        bar.className = 'ppt-theme-mini-bar';
        bar.style.background = `linear-gradient(90deg, #${t.accent}, #${t.accent2})`;
        const dot = document.createElement('span');
        dot.className = 'ppt-theme-mini-dot';
        dot.style.background = '#' + t.accent;
        mini.append(bar, dot);

        const meta = document.createElement('span');
        meta.className = 'ppt-theme-meta';
        const name = document.createElement('span');
        name.className = 'ppt-theme-name';
        name.textContent = t.name;
        const tag = document.createElement('span');
        tag.className = 'ppt-theme-tag';
        tag.textContent = t.tag;
        meta.append(name, tag);

        card.append(mini, meta);
        card.onclick = () => selectPPTTheme(key);
        grid.appendChild(card);
    }
}

function selectPPTTheme(theme) {
    pptTheme = pptResolveTheme(theme);
    const sel = pptEl('ppt-template');
    if (sel && sel.value !== pptTheme) sel.value = pptTheme;
    if (AppState.currentDeck) AppState.currentDeck.theme = pptTheme;
    pptRenderThemeGrid();
    pptApplyTheme();

    // Refresh auto-generated theme graphics (keep real photos and uploaded images untouched).
    if (AppState.currentDeck?.slides?.some(s => s.imageSource === 'graphic')) {
        clearTimeout(pptThemeGraphicTimer);
        pptThemeGraphicTimer = setTimeout(() => {
            if (AppState.currentDeck) pptRefreshThemeGraphics(AppState.currentDeck);
        }, 180);
    }
}

function pptApplyTheme() {
    const t = pptGetThemeSpec(pptTheme);
    for (const el of document.querySelectorAll('#slide-canvas-wrapper,#pres-slide-display .slide-canvas-wrapper')) {
        el.dataset.pptTheme = pptTheme;
        el.dataset.pptLight = t.light ? '1' : '0';
        el.style.background = `linear-gradient(135deg,#${t.bg},#${t.bg2})`;
        el.style.color = '#' + t.fg;
        el.style.fontFamily = t.font === 'Georgia' ? 'Georgia, "Times New Roman", serif' : '';
        el.style.borderColor = '#' + t.cardBorder;
        el.querySelectorAll('.slide-main-title,.slide-bullet-item,.slide-takeaway,.slide-number,.slide-media-caption').forEach(x => {
            x.style.color = '#' + t.fg;
        });
        el.querySelectorAll('.slide-stage-tag').forEach(x => {
            x.style.color = '#' + t.accent;
            x.style.background = t.light ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.09)';
            x.style.border = `1px solid #${t.accent}55`;
        });
        el.querySelectorAll('.slide-takeaway').forEach(x => {
            x.style.background = t.light ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.06)';
            x.style.borderLeft = `3px solid #${t.accent}`;
        });
        el.querySelectorAll('.slide-body-card').forEach(x => {
            x.style.borderColor = '#' + t.cardBorder;
        });
        el.querySelectorAll('.slide-media-panel').forEach(x => {
            x.style.borderColor = `#${t.accent}66`;
        });
    }
}

function pptSlideLayoutMode(idx, total) {
    if (idx === 0) return 'hero';
    if (idx === total - 1 && total >= 3) return 'summary';
    return idx % 2 === 1 ? 'split' : 'split-alt';
}

function pptEnsureSplitContainer() {
    const canvas = pptEl('slide-canvas');
    const contentBox = pptEl('slide-content');
    if (!canvas || !contentBox) return null;
    let grid = canvas.querySelector('.slide-split-grid');
    if (!grid) {
        grid = document.createElement('div');
        grid.className = 'slide-split-grid';
        const bodyCard = document.createElement('div');
        bodyCard.className = 'slide-body-card';
        const mediaPanel = document.createElement('div');
        mediaPanel.className = 'slide-media-panel';
        mediaPanel.id = 'slide-media-panel';
        mediaPanel.hidden = true;
        const img = document.createElement('img');
        img.className = 'slide-media-img';
        img.id = 'slide-media-img';
        img.alt = 'Slide visual';
        const cap = document.createElement('div');
        cap.className = 'slide-media-caption';
        cap.id = 'slide-media-caption';
        mediaPanel.append(img, cap);

        contentBox.before(grid);
        bodyCard.appendChild(contentBox);
        grid.append(bodyCard, mediaPanel);
    }
    return grid;
}

function pptSyncVisualToolbar(slide) {
    const captionEl = pptEl('ppt-visual-caption');
    const queryEl = pptEl('ppt-slide-img-query');
    const removeBtn = pptEl('btn-ppt-remove-img');
    const hasImg = Boolean(pptSafeImageSrc(slide?.image));
    if (queryEl) {
        queryEl.value = '';
        queryEl.placeholder = pptDecodeEntities(slide?.imageQuery || slide?.title || 'Picture keyword...');
    }
    if (captionEl) {
        captionEl.textContent = hasImg
            ? (slide.imageCaption || 'Slide picture attached')
            : 'No picture on this slide';
    }
    if (removeBtn) removeBtn.disabled = !hasImg;
}

function pptRenderSafeCurrentSlide() {
    if (!AppState.currentDeck || !AppState.currentDeck.slides.length) return;
    const deck = AppState.currentDeck;
    const idx = Math.max(0, Math.min(AppState.currentSlideIdx, deck.slides.length - 1));
    AppState.currentSlideIdx = idx;
    const slide = deck.slides[idx];

    pptEl('deck-title-display').textContent = pptDecodeEntities(deck.title);
    pptEl('deck-badge-display').textContent = pptDecodeEntities(deck.badge);
    pptEl('slide-stage').textContent = pptDecodeEntities(slide.stage);
    pptEl('slide-number').textContent = `Slide ${idx + 1} of ${deck.slides.length}`;
    pptEl('slide-title').textContent = pptDecodeEntities(slide.title);

    const grid = pptEnsureSplitContainer();
    const contentBox = pptEl('slide-content');
    contentBox.replaceChildren();
    const icons = ['fa-circle-check text-indigo', 'fa-bolt text-amber', 'fa-chart-simple text-emerald', 'fa-sparkles text-cyan'];
    (slide.bullets || []).forEach((bullet, bIdx) => {
        const item = document.createElement('div');
        item.className = 'slide-bullet-item';
        const icon = document.createElement('i');
        icon.className = 'fa-solid ' + icons[bIdx % icons.length];
        const textWrap = document.createElement('div');
        textWrap.textContent = pptDecodeEntities(bullet);
        item.append(icon, textWrap);
        contentBox.appendChild(item);
    });

    const layoutMode = pptSlideLayoutMode(idx, deck.slides.length);
    const wrapperEl = pptEl('slide-canvas-wrapper');
    if (wrapperEl) wrapperEl.dataset.pptLayout = layoutMode;

    const safeImg = pptSafeImageSrc(slide.image);
    const mediaPanel = grid ? grid.querySelector('.slide-media-panel') : pptEl('slide-media-panel');
    const mediaImg = grid ? grid.querySelector('.slide-media-img') : pptEl('slide-media-img');
    const mediaCap = grid ? grid.querySelector('.slide-media-caption') : pptEl('slide-media-caption');
    if (grid && mediaPanel && mediaImg) {
        if (safeImg) {
            mediaImg.src = safeImg;
            mediaImg.alt = pptDecodeEntities(slide.imageQuery || slide.title || 'Slide illustration');
            if (mediaCap) mediaCap.textContent = pptDecodeEntities(slide.imageCaption || '');
            mediaPanel.hidden = false;
            grid.className = 'slide-split-grid has-media' + (layoutMode === 'split-alt' ? ' is-alt' : '');
        } else {
            mediaImg.removeAttribute('src');
            mediaPanel.hidden = true;
            grid.className = 'slide-split-grid';
        }
    }

    const takeawayEl = pptEl('slide-takeaway');
    takeawayEl.replaceChildren();
    const takeawayIcon = document.createElement('i');
    takeawayIcon.className = 'fa-solid fa-bullseye text-cyan';
    const takeawaySpan = document.createElement('span');
    takeawaySpan.textContent = pptDecodeEntities(slide.takeaway);
    takeawayEl.append(takeawayIcon, ' ', takeawaySpan);

    pptEl('slide-speaker-notes').textContent = pptMock
        ? 'Speaker notes hidden during mock presentation.'
        : `"${pptDecodeEntities(slide.notes)}"`;

    const dotsBox = pptEl('slide-dots');
    dotsBox.replaceChildren();
    deck.slides.forEach((_, dotIdx) => {
        const dot = document.createElement('div');
        dot.className = 'slide-dot' + (dotIdx === idx ? ' active' : '');
        dot.onclick = () => {
            AppState.currentSlideIdx = dotIdx;
            renderCurrentSlide();
        };
        dotsBox.appendChild(dot);
    });

    window.PrepDeck?.display(deck,idx,!!pptMock);
    pptSyncVisualToolbar(slide);
    pptApplyTheme();
    if (pptCoaching && AppState.currentDeck) {
        pptEl('ppt-coach-status').textContent = `Coaching: slide ${idx + 1} of ${deck.slides.length}. Read the notes, then explain in your own words.`;
    }
}

renderCurrentSlide = pptRenderSafeCurrentSlide;

renderPresentationSlide = function () {
    if (!AppState.currentDeck || !AppState.currentDeck.slides.length) return;
    const deck = AppState.currentDeck;
    const idx = Math.max(0, Math.min(AppState.currentSlideIdx, deck.slides.length - 1));
    const slide = deck.slides[idx];
    const container = pptEl('pres-slide-display');
    pptEl('pres-counter').textContent = `Slide ${idx + 1} of ${deck.slides.length}`;

    const layoutMode = pptSlideLayoutMode(idx, deck.slides.length);
    const wrapper = document.createElement('div');
    wrapper.className = 'slide-canvas-wrapper';
    wrapper.dataset.pptLayout = layoutMode;
    wrapper.style.cssText = 'width: 100%; max-width: 980px; height: auto;';

    const canvas = document.createElement('div');
    canvas.className = 'slide-canvas';

    const header = document.createElement('div');
    header.className = 'slide-header';
    const stageEl = document.createElement('div');
    stageEl.className = 'slide-stage-tag';
    stageEl.textContent = pptDecodeEntities(slide.stage);
    const numEl = document.createElement('div');
    numEl.className = 'slide-number';
    numEl.textContent = `Slide ${idx + 1} of ${deck.slides.length}`;
    header.append(stageEl, numEl);

    const titleEl = document.createElement('h2');
    titleEl.className = 'slide-main-title';
    titleEl.textContent = pptDecodeEntities(slide.title);

    const splitGrid = document.createElement('div');
    const safeImg = pptSafeImageSrc(slide.image);
    splitGrid.className = 'slide-split-grid' + (safeImg ? (' has-media' + (layoutMode === 'split-alt' ? ' is-alt' : '')) : '');

    const bodyCard = document.createElement('div');
    bodyCard.className = 'slide-body-card';
    const bodyEl = document.createElement('div');
    bodyEl.className = 'slide-body-content';
    (slide.bullets || []).forEach(b => {
        const row = document.createElement('div');
        row.className = 'slide-bullet-item';
        const icon = document.createElement('i');
        icon.className = 'fa-solid fa-circle-check text-indigo';
        const textDiv = document.createElement('div');
        textDiv.textContent = pptDecodeEntities(b);
        row.append(icon, textDiv);
        bodyEl.appendChild(row);
    });
    bodyCard.appendChild(bodyEl);
    splitGrid.appendChild(bodyCard);

    if (safeImg) {
        const mediaPanel = document.createElement('div');
        mediaPanel.className = 'slide-media-panel';
        const imgEl = document.createElement('img');
        imgEl.className = 'slide-media-img';
        imgEl.src = safeImg;
        imgEl.alt = pptDecodeEntities(slide.imageQuery || slide.title || 'Slide visual');
        mediaPanel.appendChild(imgEl);
        if (slide.imageCaption) {
            const capEl = document.createElement('div');
            capEl.className = 'slide-media-caption';
            capEl.textContent = pptDecodeEntities(slide.imageCaption);
            mediaPanel.appendChild(capEl);
        }
        splitGrid.appendChild(mediaPanel);
    }

    const footer = document.createElement('div');
    footer.className = 'slide-footer';
    const takeaway = document.createElement('div');
    takeaway.className = 'slide-takeaway';
    const tIcon = document.createElement('i');
    tIcon.className = 'fa-solid fa-bullseye text-cyan';
    const tSpan = document.createElement('span');
    tSpan.textContent = pptDecodeEntities(slide.takeaway);
    takeaway.append(tIcon, ' ', tSpan);
    footer.appendChild(takeaway);

    canvas.append(header, titleEl, splitGrid, footer);
    wrapper.appendChild(canvas);
    container.replaceChildren(wrapper);
    pptApplyTheme();
};

function pptWrapCanvasLines(ctx, text, maxW, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
        const test = cur + ' ' + words[i];
        if (ctx.measureText(test).width <= maxW) {
            cur = test;
        } else {
            lines.push(cur);
            cur = words[i];
            if (lines.length >= maxLines - 1) break;
        }
    }
    if (lines.length < maxLines) lines.push(cur);
    return lines;
}

function pptGenerateClientGraphic(slide, themeKey = pptTheme, idx = 0) {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 800;
        canvas.height = 520;
        const ctx = canvas.getContext && canvas.getContext('2d');
        if (!ctx) return { image: '', source: 'none', caption: '', source_url: '' };

        const t = pptGetThemeSpec(themeKey);
        const grad = ctx.createLinearGradient(0, 0, 800, 520);
        grad.addColorStop(0, '#' + t.bg);
        grad.addColorStop(1, '#' + t.bg2);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 800, 520);

        ctx.globalAlpha = 0.16;
        ctx.fillStyle = '#' + t.accent;
        ctx.beginPath();
        ctx.arc(690, 90, 170, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#' + t.accent2;
        ctx.beginPath();
        ctx.arc(90, 440, 150, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.fillStyle = t.light ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.72)';
        ctx.strokeStyle = '#' + t.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(42, 42, 716, 436, 22);
        else ctx.rect(42, 42, 716, 436);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#' + t.accent;
        ctx.fillRect(72, 42, 656, 5);

        ctx.font = 'bold 18px sans-serif';
        ctx.fillStyle = '#' + t.accent;
        ctx.fillText(String(slide.stage || `SLIDE ${idx + 1}`).toUpperCase().slice(0, 32), 74, 92);

        ctx.font = 'bold 28px sans-serif';
        ctx.fillStyle = '#' + t.fg;
        const titleLines = pptWrapCanvasLines(ctx, slide.title || slide.imageQuery || 'Presentation Visual', 650, 2);
        let y = 136;
        for (const line of titleLines) {
            ctx.fillText(line, 74, y);
            y += 38;
        }

        const bullets = (slide.bullets || []).slice(0, 3);
        y += 14;
        ctx.font = '18px sans-serif';
        bullets.forEach((b, bIdx) => {
            if (y > 430) return;
            ctx.fillStyle = t.light ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.07)';
            ctx.fillRect(74, y - 24, 652, 48);
            ctx.fillStyle = '#' + t.accent2;
            ctx.fillRect(84, y - 14, 34, 28);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 15px sans-serif';
            ctx.fillText(`0${bIdx + 1}`, 91, y + 6);
            ctx.fillStyle = '#' + t.fg;
            ctx.font = '18px sans-serif';
            const bl = pptWrapCanvasLines(ctx, b, 575, 1)[0] || '';
            ctx.fillText(bl, 132, y + 6);
            y += 62;
        });

        const dataUrl = canvas.toDataURL('image/png');
        return {
            image: dataUrl,
            source: 'graphic',
            caption: `Theme Visual: ${slide.imageQuery || slide.title || 'Slide'}`,
            source_url: ''
        };
    } catch (e) {
        return { image: '', source: 'none', caption: '', source_url: '' };
    }
}

async function pptLoadUrlAsDataUrl(url, themeSpec) {
    return new Promise((resolve) => {
        if (typeof Image === 'undefined') { resolve(''); return; }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timer = setTimeout(() => resolve(''), 5500);
        img.onload = () => {
            clearTimeout(timer);
            try {
                const canvas = document.createElement('canvas');
                canvas.width = 800;
                canvas.height = 520;
                const ctx = canvas.getContext && canvas.getContext('2d');
                if (!ctx) { resolve(''); return; }
                const scale = Math.max(800 / Math.max(1, img.width), 520 / Math.max(1, img.height));
                const dw = img.width * scale, dh = img.height * scale;
                ctx.fillStyle = '#' + (themeSpec?.bg || '060b19');
                ctx.fillRect(0, 0, 800, 520);
                ctx.drawImage(img, (800 - dw) / 2, (520 - dh) / 2, dw, dh);
                resolve(canvas.toDataURL('image/jpeg', 0.86));
            } catch (e) {
                resolve('');
            }
        };
        img.onerror = () => { clearTimeout(timer); resolve(''); };
        img.src = url;
    });
}

const pptStopWords = new Set(['introduction', 'overview', 'conclusion', 'summary', 'takeaways', 'takeaway', 'understanding', 'challenges', 'benefits', 'applications', 'future', 'roadmap', 'context', 'system', 'systems', 'for', 'and', 'the', 'with', 'about', 'how', 'why', 'what', 'when', 'where', 'using', 'based', 'approach', 'strategy', 'framework', 'implementation', 'modern', 'smart', 'practical', 'key', 'core', 'next', 'steps']);
const pptShortAllow = new Set(['ai', 'ml', 'dl', 'vr', 'ar', '5g', '6g', 'ev', 'pv', 'ui', 'ux', 'os', 'db', 'hr', 'it', 'cs']);
const pptKeepTok = w => { const lw = w.toLowerCase(); return (w.length > 2 || pptShortAllow.has(lw)) && !pptStopWords.has(lw); };

function pptScoreCandidate(c, topicTokens, queryTokens, isCurated = false) {
    const metaLow = String(c.meta || '').toLowerCase();
    if (/(logo|icon|coat|arms|emblem|seal|flag|locator|signature|grave|tomb|book cover|album cover|screenshot|meme|stamp|receipt|clipart)/.test(metaLow)) {
        return -99;
    }
    if (/(shutterstock|istockphoto|alamy|gettyimages|dreamstime|123rf|depositphotos)/.test(String(c.url || '').toLowerCase())) {
        return -99;
    }
    if (c.w && c.h) {
        const r = c.w / Math.max(1, c.h);
        if (c.w < 220 || c.h < 140 || r < 0.72 || r > 2.9) return -99;
    }
    let stem = '';
    try {
        const rawPath = (typeof URL !== 'undefined') ? new URL(c.url).pathname : String(c.url || '').split('?')[0].split('#')[0];
        stem = decodeURIComponent(rawPath.split('/').pop() || '');
    } catch (e) {
        stem = String(c.url || '').split('?')[0].split('#')[0].split('/').pop() || '';
    }
    const stemBase = stem.replace(/\.[^.]+$/, '');
    if (/^(?:img|dsc|dscn|dscf|pxl|dcim)[_\-\s]?\d{3,}$|^(?:photo|image|pic)[_\-\s]?\d{3,}$|^p\d{5,}$/i.test(stemBase)) {
        return -60;
    }
    const combined = `${metaLow} ${stemBase.replace(/[_.-]+/g, ' ').toLowerCase()}`;
    const tokens = new Set((combined.match(/[a-z0-9]+/g) || []).filter(w => w.length > 2 || pptShortAllow.has(w)));
    let topicHits = 0, queryHits = 0;
    for (const t of topicTokens) {
        if (tokens.has(t) || (t.length > 3 && [...tokens].some(x => x.length > 3 && (x.includes(t) || t.includes(x))))) topicHits++;
    }
    for (const q of queryTokens) {
        if (tokens.has(q) || (q.length > 3 && [...tokens].some(x => x.length > 3 && (x.includes(q) || q.includes(x))))) queryHits++;
    }
    const meaningfulMeta = (metaLow.match(/[a-z0-9]{2,}/g) || []).filter(w => !['file', 'jpg', 'jpeg', 'png', 'webp', 'image', 'photo', 'untitled'].includes(w));
    if ((topicTokens.length && topicHits === 0) || !queryHits || (!meaningfulMeta.length && !topicHits)) return -50;
    let sc = topicHits * 4 + queryHits * 2;
    if (c.w && c.h && c.w / c.h >= 1.15 && c.w / c.h <= 2.15) sc += 2;
    return sc;
}

async function pptSearchOnlinePhotoBrowser(queries, excludeSet, themeSpec, deckTitle = '') {
    const topicTokens = (String(deckTitle || '').toLowerCase().match(/[a-z0-9]+/g) || []).filter(pptKeepTok);
    const imgKeys = window.PrepAIConfig?.getImageKeys?.() || {};
    for (const q of queries) {
        if (!q || q.length < 2) continue;
        const qTokens = (q.toLowerCase().match(/[a-z0-9]+/g) || []).filter(pptKeepTok);
        const tToks = topicTokens.length ? topicTokens : qTokens;
        const candidates = [];

        // 0. Optional browser Google Custom Search JSON Image API if configured
        if (imgKeys.google_cse_key && imgKeys.google_cse_cx) {
            try {
                const gRes = await fetch(`https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(imgKeys.google_cse_key)}&cx=${encodeURIComponent(imgKeys.google_cse_cx)}&q=${encodeURIComponent(q)}&searchType=image&imgType=photo&safe=active&num=8`);
                if (gRes.ok) {
                    const gj = await gRes.json();
                    for (const item of (gj.items || [])) {
                        const u = item.link || item.image?.thumbnailLink || '';
                        const disp = String(item.displayLink || '').toLowerCase();
                        if (u.startsWith('https://') && !/(shutterstock|istockphoto|alamy|gettyimages|dreamstime|123rf|depositphotos)/i.test(u + ' ' + disp)) {
                            candidates.push({ url: u, caption: `Google Images: ${q}`, meta: `${item.title || ''} ${item.snippet || ''}`, w: item.image?.width || 0, h: item.image?.height || 0, curated: true });
                        }
                    }
                }
            } catch (e) { }
        }

        // 1. Openverse Creative Commons Photographs (CORS-enabled, no key needed)
        if (candidates.length < 3) {
            try {
                const ovRes = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&category=photograph&aspect_ratio=wide&page_size=12&mature=false`);
                if (ovRes.ok) {
                    const ov = await ovRes.json();
                    for (const item of (ov.results || [])) {
                        const u = item.thumbnail || item.url || '';
                        const tags = (item.tags || []).map(t => t?.name || '').join(' ');
                        const meta = `${item.title || ''} ${tags}`.trim();
                        if (u.startsWith('https://') && !/\.(svg|gif|tif)(\?|$)/i.test(u)) {
                            candidates.push({ url: u, caption: `Openverse: ${q}`, meta, w: item.width || 0, h: item.height || 0, curated: false });
                        }
                    }
                }
            } catch (e) { }
        }

        // 2. Wikipedia PageImages (CORS origin=*)
        if (candidates.length < 4) {
            try {
                const wpRes = await fetch(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=10&prop=pageimages&piprop=thumbnail&pithumbsize=900&format=json&origin=*`);
                if (wpRes.ok) {
                    const wp = await wpRes.json();
                    const pages = Object.values(wp?.query?.pages || {}).sort((a, b) => (a.index || 999) - (b.index || 999));
                    for (const pg of pages) {
                        const u = pg?.thumbnail?.source || '';
                        const w = pg?.thumbnail?.width || 0;
                        const h = pg?.thumbnail?.height || 0;
                        if (u.startsWith('https://') && !/\.(svg|gif|tif)$/i.test(u) && !/flag_of|coat_of_arms|blank_map/i.test(u)) {
                            candidates.push({ url: u, caption: `Wikipedia: ${q}`, meta: pg.title || '', w, h, curated: false });
                        }
                    }
                }
            } catch (e) { }
        }

        // 3. Wikimedia Commons bitmap files (CORS origin=*)
        if (candidates.length < 4) {
            try {
                const cmRes = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent('filetype:bitmap ' + q)}&gsrlimit=12&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900&format=json&origin=*`);
                if (cmRes.ok) {
                    const cm = await cmRes.json();
                    const pages = Object.values(cm?.query?.pages || {}).sort((a, b) => (a.index || 999) - (b.index || 999));
                    for (const pg of pages) {
                        const pgTitle = String(pg.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');
                        for (const info of (pg.imageinfo || [])) {
                            const u = info.thumburl || info.url || '';
                            const w = info.thumbwidth || info.width || 0;
                            const h = info.thumbheight || info.height || 0;
                            if (u.startsWith('https://') && /^image\/(jpeg|png|webp)$/i.test(info.mime || '')) {
                                candidates.push({ url: u, caption: `Wikimedia Commons: ${q}`, meta: pgTitle, w, h, curated: false });
                            }
                        }
                    }
                }
            } catch (e) { }
        }

        const scored = candidates
            .map((c, idx) => ({ c, idx, sc: pptScoreCandidate(c, tToks, qTokens, c.curated) }))
            .filter(x => x.sc >= -20)
            .sort((a, b) => (b.sc - a.sc) || (a.idx - b.idx));

        for (const { c } of scored) {
            if (excludeSet.has(c.url)) continue;
            excludeSet.add(c.url);
            const dataUrl = await pptLoadUrlAsDataUrl(c.url, themeSpec);
            return {
                image: dataUrl || c.url,
                source: 'photo',
                caption: c.caption,
                source_url: c.url
            };
        }
    }
    return null;
}

function pptBuildBrowserQueries(slide, deckTitle, isCustom = false) {
    const cleanWords = txt => (String(txt || '').replace(/[^a-zA-Z0-9\s]/g, ' ').split(/\s+/)).filter(pptKeepTok);
    const topicWords = cleanWords(deckTitle);
    const out = [];
    const add = s => { const t = String(s || '').trim(); if (t && !out.includes(t)) out.push(t); };

    const rawQ = String(slide.imageQuery || '').trim();
    if (isCustom && rawQ) {
        add(rawQ);
    } else if (rawQ) {
        const qSet = new Set(cleanWords(rawQ).map(w => w.toLowerCase()));
        const sharesTopic = topicWords.some(t => qSet.has(t.toLowerCase()));
        if (sharesTopic || !topicWords.length) add(rawQ);
        else add([...topicWords.slice(0, 2), ...cleanWords(rawQ).slice(0, 2)].join(' '));
    }

    const slideWords = cleanWords(slide.title).filter(w => !topicWords.some(t => t.toLowerCase() === w.toLowerCase()));
    if (topicWords.length && slideWords.length) add([...topicWords.slice(0, 2), ...slideWords.slice(0, 2)].join(' '));
    if (topicWords.length) add(topicWords.slice(0, 3).join(' '));
    if (topicWords.length >= 2) add(topicWords.slice(0, 2).join(' '));
    return out.slice(0, 5);
}

async function pptPopulateDeckVisuals(deck, visualMode = 'smart') {
    if (!deck || !Array.isArray(deck.slides) || !deck.slides.length) return;
    if (visualMode === 'none') {
        deck.slides.forEach(s => {
            s.image = '';
            s.imageSource = 'none';
            s.imageCaption = '';
        });
        return;
    }

    let backendOk = false;
    try {
        const j = await pptRequest('images', {
            topic: deck.title,
            slides: deck.slides.map(s => ({
                query: s.imageQuery || s.title || deck.title,
                title: s.title,
                bullets: s.bullets,
                stage: s.stage
            })),
            theme: pptTheme,
            mode: visualMode,
            image_keys: window.PrepAIConfig?.getImageKeys?.()
        });
        if (Array.isArray(j.images)) {
            backendOk = true;
            deck.slides.forEach((s, i) => {
                const info = j.images[i] || {};
                s.image = pptSafeImageSrc(info.image) || '';
                s.imageSource = info.source || (s.image ? 'graphic' : 'none');
                s.imageCaption = info.caption || '';
                if (info.source_url) {
                    s._seenUrls = s._seenUrls || [];
                    if (!s._seenUrls.includes(info.source_url)) s._seenUrls.push(info.source_url);
                }
            });
        }
    } catch (e) { }

    // If mode is 'smart' and any slide still lacks an online photo (e.g. server offline or backend network blocked), try browser CORS photo search.
    if (!backendOk && visualMode === 'smart' && deck.slides.some(s => s.imageSource !== 'photo')) {
        const seenUrls = new Set();
        const themeSpec = pptGetThemeSpec(pptTheme);
        for (let i = 0; i < deck.slides.length; i++) {
            const s = deck.slides[i];
            if (s.imageSource === 'photo' && pptSafeImageSrc(s.image)) continue;
            const online = await pptSearchOnlinePhotoBrowser(pptBuildBrowserQueries(s, deck.title), seenUrls, themeSpec, deck.title);
            if (online) {
                s.image = online.image;
                s.imageSource = 'photo';
                s.imageCaption = online.caption;
                s._seenUrls = s._seenUrls || [];
                s._seenUrls.push(online.source_url);
            }
        }
    }

    deck.slides.forEach((s, i) => {
        if (!pptSafeImageSrc(s.image)) {
            const g = pptGenerateClientGraphic(s, pptTheme, i);
            s.image = g.image;
            s.imageSource = g.source;
            s.imageCaption = g.caption;
        }
    });
}

async function pptRefreshThemeGraphics(deck) {
    const graphicIndexes = [];
    deck.slides.forEach((s, i) => {
        if (s.imageSource === 'graphic') graphicIndexes.push(i);
    });
    if (!graphicIndexes.length) return;
    try {
        const j = await pptRequest('images', {
            slides: graphicIndexes.map(i => ({
                query: deck.slides[i].imageQuery || deck.slides[i].title || deck.title,
                title: deck.slides[i].title,
                bullets: deck.slides[i].bullets,
                stage: deck.slides[i].stage
            })),
            theme: pptTheme,
            mode: 'graphics'
        });
        if (Array.isArray(j.images)) {
            graphicIndexes.forEach((slideIdx, pos) => {
                if (AppState.currentDeck !== deck) return;
                const info = j.images[pos] || {};
                if (pptSafeImageSrc(info.image)) {
                    deck.slides[slideIdx].image = info.image;
                    deck.slides[slideIdx].imageCaption = info.caption || deck.slides[slideIdx].imageCaption;
                }
            });
            if (AppState.currentDeck === deck) renderCurrentSlide();
            return;
        }
    } catch (e) { }
    graphicIndexes.forEach(slideIdx => {
        const g = pptGenerateClientGraphic(deck.slides[slideIdx], pptTheme, slideIdx);
        if (g.image) {
            deck.slides[slideIdx].image = g.image;
            deck.slides[slideIdx].imageCaption = g.caption;
        }
    });
    if (AppState.currentDeck === deck) renderCurrentSlide();
}

async function pptRefreshCurrentSlideImage() {
    const deck = AppState.currentDeck;
    if (!deck || !deck.slides.length) return;
    const idx = AppState.currentSlideIdx;
    const slide = deck.slides[idx];
    const customQuery = (pptEl('ppt-slide-img-query')?.value || '').trim();
    const query = customQuery || slide.imageQuery || slide.title || deck.title;
    if (customQuery) slide.imageQuery = customQuery;

    const btn = pptEl('btn-ppt-refresh-img');
    if (btn) btn.disabled = true;
    const visualMode = pptEl('ppt-visual-mode')?.value || 'smart';
    const mode = visualMode === 'none' ? 'smart' : visualMode;

    try {
        const allSeen = [...new Set([...(slide._seenUrls || []), ...deck.slides.flatMap(x => x._seenUrls || [])])];
        const res = await pptRequest('image', {
            topic: deck.title,
            query,
            is_custom_query: Boolean(customQuery),
            title: slide.title,
            bullets: slide.bullets,
            stage: slide.stage,
            theme: pptTheme,
            mode,
            exclude_urls: allSeen,
            index: idx,
            image_keys: window.PrepAIConfig?.getImageKeys?.()
        });
        slide.image = pptSafeImageSrc(res.image) || '';
        slide.imageSource = res.source || 'graphic';
        slide.imageCaption = res.caption || '';
        if (res.source_url) {
            slide._seenUrls = slide._seenUrls || [];
            if (!slide._seenUrls.includes(res.source_url)) slide._seenUrls.push(res.source_url);
        }
        renderCurrentSlide();
        showToast('Updated slide picture.', 'success');
    } catch (e) {
        const seen = new Set([...(slide._seenUrls || []), ...deck.slides.flatMap(x => x._seenUrls || [])]);
        const online = mode === 'smart'
            ? await pptSearchOnlinePhotoBrowser(pptBuildBrowserQueries({ ...slide, imageQuery: query }, deck.title, Boolean(customQuery)), seen, pptGetThemeSpec(pptTheme), customQuery ? query : deck.title)
            : null;
        if (online) {
            slide.image = online.image;
            slide.imageSource = 'photo';
            slide.imageCaption = online.caption;
            slide._seenUrls = [...seen];
            renderCurrentSlide();
            showToast('Updated slide picture from online search.', 'success');
        } else {
            const g = pptGenerateClientGraphic(slide, pptTheme, idx);
            if (g.image) {
                slide.image = g.image;
                slide.imageSource = g.source;
                slide.imageCaption = g.caption;
                renderCurrentSlide();
                showToast('Updated slide theme graphic.', 'info');
            }
        }
    } finally {
        if (btn) btn.disabled = false;
    }
}

function pptUploadSlideImage(file) {
    const deck = AppState.currentDeck;
    if (!deck || !deck.slides.length || !file) return;
    if (!file.type.startsWith('image/')) {
        showToast('Select a valid image file (PNG, JPG, WebP).', 'warn');
        return;
    }
    if (file.size > 10 * 1024 * 1024) {
        showToast('Image file must be under 10 MB.', 'warn');
        return;
    }
    const slide = deck.slides[AppState.currentSlideIdx];
    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 800;
            canvas.height = 520;
            const ctx = canvas.getContext('2d');
            const scale = Math.max(800 / img.width, 520 / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            const t = pptGetThemeSpec(pptTheme);
            ctx.fillStyle = '#' + t.bg;
            ctx.fillRect(0, 0, 800, 520);
            ctx.drawImage(img, (800 - dw) / 2, (520 - dh) / 2, dw, dh);
            slide.image = canvas.toDataURL('image/jpeg', 0.86);
            slide.imageSource = 'upload';
            slide.imageCaption = `Uploaded: ${file.name}`;
            renderCurrentSlide();
            showToast(`Added "${file.name}" to slide ${AppState.currentSlideIdx + 1}.`, 'success');
        };
        img.onerror = () => showToast('Could not read that image file.', 'warn');
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
}

function pptRemoveCurrentSlideImage() {
    const deck = AppState.currentDeck;
    if (!deck || !deck.slides.length) return;
    const slide = deck.slides[AppState.currentSlideIdx];
    slide.image = '';
    slide.imageSource = 'none';
    slide.imageCaption = '';
    renderCurrentSlide();
}

function pptLoadSavedAIConfig() { return window.PrepAIConfig?.get?.() || {provider:'auto',model:'',base_url:'',api_key:''}; }

function pptGetAIConfig() {
    if (!window.PrepAIConfig?.localSettingsAllowed?.()) return pptLoadSavedAIConfig();
    const providerEl = pptEl('ppt-provider-select');
    if (!providerEl) return pptLoadSavedAIConfig();
    return {
        provider: providerEl.value || 'auto',
        model: (pptEl('ppt-model-input')?.value || '').trim(),
        base_url: (pptEl('ppt-base-url-input')?.value || '').trim(),
        api_key: (pptEl('ppt-api-key-input')?.value || '').trim()
    };
}

function pptSyncProviderFields() {
    const provider = pptEl('ppt-provider-select')?.value || 'auto';
    const meta = pptProviderMeta[provider] || pptProviderMeta.auto;
    if (pptEl('ppt-model-input')) pptEl('ppt-model-input').placeholder = meta.modelPlaceholder;
    if (pptEl('ppt-base-url-wrap')) pptEl('ppt-base-url-wrap').hidden = !meta.needsBase;
    if (pptEl('ppt-base-url-input') && meta.basePlaceholder) pptEl('ppt-base-url-input').placeholder = meta.basePlaceholder;
    if (pptEl('ppt-api-key-wrap')) pptEl('ppt-api-key-wrap').hidden = !meta.needsKey;
}

function pptSaveAIConfig() {
    const cfg = pptGetAIConfig();
    window.PrepAIConfig?.set?.(cfg);
    pptRefreshAIStatus();
    window.PrepAIConfig?.refreshStatus?.();
}

function pptResetAIConfig() {
    window.PrepAIConfig?.set?.({provider:'auto'});
    if (pptEl('ppt-provider-select')) pptEl('ppt-provider-select').value = 'auto';
    if (pptEl('ppt-model-input')) pptEl('ppt-model-input').value = '';
    if (pptEl('ppt-base-url-input')) pptEl('ppt-base-url-input').value = '';
    if (pptEl('ppt-api-key-input')) pptEl('ppt-api-key-input').value = '';
    pptSyncProviderFields();
    pptRefreshAIStatus();
    window.PrepAIConfig?.refreshStatus?.();
}

async function pptRefreshAIStatus() {
    const badge = pptEl('ppt-ai-badge');
    const help = pptEl('ppt-ai-help');
    if (!badge) return;
    const cfg = pptGetAIConfig();
    if (cfg.provider !== 'auto') {
        const meta = pptProviderMeta[cfg.provider] || {};
        const modelLabel = cfg.model || meta.modelPlaceholder || 'default';
        if (meta.needsKey && !cfg.api_key && cfg.provider !== 'custom') {
            badge.className = 'ppt-ai-badge is-offline';
            badge.textContent = `${cfg.provider}: Needs Key`;
            if (help) help.textContent = `Enter your ${cfg.provider} API key above to generate AI slides.`;
        } else {
            badge.className = 'ppt-ai-badge is-ready';
            badge.textContent = `${cfg.provider}: ${modelLabel}`;
            if (help) help.textContent = `Configured to send slide prompts to ${cfg.provider} (${modelLabel}).`;
        }
        return;
    }

    try {
        const res = await fetch('/api/ppt/status');
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) throw Error('status unavailable');
        const s = await res.json();
        if (s.configured) {
            badge.className = 'ppt-ai-badge is-ready';
            badge.textContent = `AI Configured: ${s.provider} (${s.model})`;
            if (help) {
                help.textContent = s.ollama_running
                    ? `Local Ollama detected (${s.ollama_models.join(', ') || s.model}).`
                    : `Server credentials configured (${s.provider}); availability is checked when generating.`;
            }
        } else if (s.ollama_running) {
            badge.className = 'ppt-ai-badge is-offline';
            badge.textContent = 'Ollama: No Model';
            if (help) help.textContent = 'Local Ollama has no model. Ask the administrator to install a model or configure Groq/OpenRouter.';
        } else {
            badge.className = 'ppt-ai-badge is-offline';
            badge.textContent = 'AI Offline';
            if (help) help.textContent = 'AI is not configured. Ask the administrator to configure a supported free provider (Groq/OpenRouter), or use Outline mode.';
        }
    } catch (e) {
        badge.className = 'ppt-ai-badge is-offline';
        badge.textContent = 'Server Offline';
        if (help) help.textContent = 'AI service unavailable. Retry or generate an offline outline from your notes.';
    }
}

function pptSetGenStatus(kind, message, actions = []) {
    const box = pptEl('ppt-gen-status');
    if (!box) return;
    if (!message) {
        box.hidden = true;
        box.replaceChildren();
        box.className = 'ppt-gen-status';
        return;
    }
    box.hidden = false;
    box.className = 'ppt-gen-status ' + (kind ? `is-${kind}` : '');
    box.replaceChildren();
    const p = document.createElement('div');
    p.textContent = message;
    box.appendChild(p);
    if (actions.length) {
        const row = document.createElement('div');
        row.className = 'ppt-gen-status-actions';
        for (const a of actions) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn-secondary btn-sm';
            b.textContent = a.label;
            b.onclick = a.onClick;
            row.appendChild(b);
        }
        box.appendChild(row);
    }
}

function pptBuildLocalOutline(topic, audience, count, notes) {
    const cleanTopic = topic
        .replace(/^(?:please\s+)?(?:can you\s+)?(?:create|make|generate|build|prepare|write|design)\s+(?:a|an)?\s*(?:ppt|pptx|powerpoint|presentation|slide\s*deck|slides|deck)\s+(?:on|about|for|regarding|explaining)\s+/i, '')
        .trim() || topic;
    const rawItems = (notes || '')
        .split(/\r?\n/)
        .map(l => l.replace(/^\s*(?:[-*•▪]+|\d+[.)]|#+)\s*/, '').trim())
        .filter(Boolean);
    const items = rawItems.length === 1 && /[;,]/.test(rawItems[0])
        ? rawItems[0].split(rawItems[0].includes(';') ? ';' : ',').map(x => x.trim()).filter(Boolean)
        : rawItems;

    const templates = [
        ['CONTEXT & OVERVIEW', `Understanding ${cleanTopic}`, `Introduce core context and key definitions of ${cleanTopic}.`],
        ['CORE CONCEPTS', `How ${cleanTopic} Works`, `Break down the primary components and structure.`],
        ['APPLICATIONS', `Use Cases & Practical Relevance`, `Show how ${cleanTopic} applies to ${audience}.`],
        ['CHALLENGES', `Key Challenges & Considerations`, `Discuss limitations, risks, and trade-offs.`],
        ['ROADMAP', `Next Steps & Future Scope`, `Outline practical implementation steps forward.`]
    ];

    const slides = [{
        stage: 'INTRODUCTION',
        title: cleanTopic,
        bullets: [
            `Presentation tailored for ${audience}.`,
            items.length ? `Key themes: ${items.slice(0, 3).join('; ')}` : `Overview of core concepts, applications, and takeaways on ${cleanTopic}.`,
            'Structured locally from your prompt and notes.'
        ],
        takeaway: `Objective: Give ${audience} a clear overview of ${cleanTopic}.`,
        notes: `Welcome everyone. Today we are covering ${cleanTopic} for ${audience}.`,
        imageQuery: cleanTopic
    }];

    const midCount = Math.max(1, count - 2);
    const buckets = Array.from({ length: midCount }, () => []);
    items.forEach((it, i) => buckets[i % midCount].push(it));

    for (let i = 0; i < midCount; i++) {
        const [stage, defTitle, defDesc] = templates[i % templates.length];
        const b = buckets[i];
        let title = b.length ? b[0].slice(0, 80) : (i >= templates.length ? `${cleanTopic}: Section ${i + 1}` : defTitle);
        if (b.length && b[0].includes(':')) {
            const parts = b[0].split(':');
            if (parts[0].trim().length <= 65) title = parts[0].trim();
        }
        const bullets = b.length
            ? (b.length >= 2 ? b.slice(0, 4) : [b[0], `Connect this point directly to ${cleanTopic} for ${audience}.`])
            : [defDesc, `Highlight practical implications of ${cleanTopic} for ${audience}.`, 'Add specific examples or supporting details before presenting.'];
        slides.push({
            stage: i >= templates.length ? `SECTION ${i + 1}` : stage,
            title,
            bullets,
            takeaway: `${title}: ${bullets[0]}`,
            notes: `On this slide, explain ${title} and connect it back to ${cleanTopic}.`,
            imageQuery: `${cleanTopic} ${title}`.slice(0, 80)
        });
    }

    if (count >= 2) {
        slides.push({
            stage: 'CONCLUSION',
            title: `Conclusion & Key Takeaways`,
            bullets: [
                `Summary of ${cleanTopic} tailored for ${audience}.`,
                items.length ? `Reviewed topics: ${items.slice(0, 3).join('; ')}` : `Key insights and next actions for ${cleanTopic}.`,
                'Thank you — open for questions and discussion.'
            ],
            takeaway: `Final Takeaway: Clear understanding of ${cleanTopic} supports better decisions.`,
            notes: `To conclude our presentation on ${cleanTopic}, thank you for your attention and feel free to ask questions.`,
            imageQuery: `${cleanTopic} future`.slice(0, 80)
        });
    }

    return slides.slice(0, count);
}

async function pptRequest(path, data) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
        let r;
        try {
            r = await fetch('/api/ppt/' + path, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
                signal: controller.signal
            });
        } catch (netErr) {
            const err = new Error(controller.signal.aborted
                ? 'The PPT AI request timed out. Please retry.'
                : 'The AI API is unreachable. Check the deployment and API configuration.');
            err.code = 'backend_unreachable';
            throw err;
        }
        const ct = r.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
            const err = new Error('PPT API unavailable (HTTP ' + r.status + '). Check the deployment.');
            err.code = 'backend_unreachable';
            throw err;
        }
        const j = await r.json();
        if (!r.ok) {
            const err = new Error(j.error || 'AI request failed');
            err.code = j.code || 'request_failed';
            err.canFallback = Boolean(j.can_fallback);
            throw err;
        }
        return j;
    } finally {
        clearTimeout(timer);
    }
}

async function pptApplyGeneratedDeck(topic, count, audience, slides, modeLabel, statusKind, statusMsg, actions = [], guard = () => true) {
    const visualMode = pptEl('ppt-visual-mode')?.value || 'smart';
    const deck = {
        title: topic,
        badge: `${count} Slides • ${audience} • ${modeLabel}`,
        slides: slides.map(s => ({
            stage: String(s.stage || 'SLIDE'),
            title: String(s.title || topic),
            bullets: Array.isArray(s.bullets) ? s.bullets.map(String) : [],
            takeaway: String(s.takeaway || ''),
            notes: String(s.notes || ''),
            imageQuery: String(s.image_query || s.imageQuery || s.title || topic),
            image: pptSafeImageSrc(s.image) || '',
            imageSource: s.imageSource || '',
            imageCaption: s.imageCaption || ''
        })),
        theme: pptTheme
    };

    if (visualMode !== 'none') {
        pptEl('ppt-progress-bar').style.width = '85%';
        pptEl('ppt-progress-text').textContent = 'Adding pictures and theme visuals to slides…';
        await pptPopulateDeckVisuals(deck, visualMode);
    }

    if (window.PrepDeck?.uploading() || !guard()) return false;
    AppState.currentDeck = deck;
    AppState.currentSlideIdx = 0;
    renderCurrentSlide();
    pptSetGenStatus(statusKind, statusMsg, actions);
    return true;
}

let pptGeneration=0;
async function generateAIDeck() {
    const generation=++pptGeneration;
    const progressOwner = window.PrepProgress?.owner();
    const stillCurrent=()=>generation===pptGeneration && progressOwner===window.PrepProgress?.owner();
    let recorded=false;
    const applyDeck=async (...args)=>{const ok=await pptApplyGeneratedDeck(...args.slice(0,7),args[7]||[],stillCurrent);if(ok && stillCurrent() && !recorded){recorded=true;try{window.PrepProgress?.add(progressOwner,'deck',{detail:topic,count});}catch(_){}}return ok;};
    const topic = pptEl('ppt-topic-input').value.trim();
    const count = Number(pptEl('ppt-count-select').value);
    const audience = pptEl('ppt-audience-select').value;
    const notes = pptEl('ppt-notes-input').value.trim();

    if (!topic || !Number.isInteger(count) || count < 3 || count > 20) {
        const msg = 'Enter a topic and 3–20 slides.';
        showToast(msg, 'warn');
        pptSetGenStatus('warn', msg);
        return;
    }

    pptMockCancel();
    pptCoaching = false;
    pptSetGenStatus('', '');
    const btn = pptEl('btn-generate-ppt');
    btn.disabled = true;
    pptEl('ppt-progress-box').style.display = 'block';
    pptEl('ppt-progress-bar').style.width = '45%';
    pptEl('ppt-progress-text').textContent = 'Generating slide content from your prompt…';

    const openSettingsAction = {
        label: window.PrepAIConfig?.localSettingsAllowed?.()?'Configure AI Provider':'AI provider status',
        onClick: () => {
            if(!window.PrepAIConfig?.localSettingsAllowed?.()){showToast('AI providers are managed by the administrator.','info');return;}
            const det = pptEl('ppt-ai-settings');
            if (det) {
                det.open = true;
                det.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }
    };

    try {
        const aiCfg = pptGetAIConfig();
        const j = await pptRequest('generate', {
            topic,
            count,
            audience,
            notes,
            ai_config: aiCfg,
            allow_fallback: aiCfg.provider === 'auto'
        });
        if(!stillCurrent())return;
        if (!Array.isArray(j.slides) || j.slides.length !== count) {
            throw Error('Invalid slide count returned.');
        }

        if (j.mode === 'outline') {
            await applyDeck(
                topic,
                count,
                audience,
                j.slides,
                'Structured Outline',
                'warn',
                j.warning || 'No AI model connected — built a structured outline from your topic and notes.',
                [openSettingsAction]
            );
            if(stillCurrent() && recorded)showToast('Generated structured slide outline with visuals.', 'info');
        } else {
            await applyDeck(
                topic,
                count,
                audience,
                j.slides,
                'AI Generated',
                'success',
                `Generated ${count} slides on "${topic}" using ${j.provider || 'AI'} (${j.model || 'model'}). Review facts before presenting.`
            );
            if(stillCurrent() && recorded)showToast('AI deck and slide visuals generated!', 'success');
        }
    } catch (e) {
        if(!stillCurrent())return;
        if (e.code === 'backend_unreachable') {
            const localSlides = pptBuildLocalOutline(topic, audience, count, notes);
            await applyDeck(
                topic,
                count,
                audience,
                localSlides,
                'Offline Outline',
                'warn',
                e.message + ' Built a local structured outline from your topic and notes instead.',
                [openSettingsAction]
            );
            if(stillCurrent() && recorded)showToast('Server offline — built local slide outline with visuals.', 'info');
        } else {
            showToast(e.message, 'warn');
            pptEl('ppt-coach-status').textContent = e.message;
            pptSetGenStatus('error', e.message+' The visible deck is the previous/sample preview until a new deck is generated.', [
                openSettingsAction,
                {
                    label: 'Build Outline from My Notes Instead',
                    onClick: async () => {
                        if(!stillCurrent() || recorded)return;
                        const localSlides = pptBuildLocalOutline(topic, audience, count, notes);
                        await applyDeck(
                            topic,
                            count,
                            audience,
                            localSlides,
                            'Structured Outline',
                            'warn',
                            'Generated a structured outline from your topic and notes.',
                            [openSettingsAction]
                        );
                    }
                }
            ]);
        }
    } finally {
        btn.disabled = false;
        pptEl('ppt-progress-box').style.display = 'none';
    }
}

function pptCoach() {
    if (!AppState.currentDeck || pptMock) return;
    pptCoaching = true;
    AppState.currentSlideIdx = 0;
    renderCurrentSlide();
    speakCurrentSlideNotes();
}

const pptOldChange = changeSlide;
changeSlide = function (d) {
    if (pptMock) return;
    pptOldChange(d);
    if (pptCoaching && !AppState.isPresentationActive) speakCurrentSlideNotes();
};

function pptDecoratePptxSlide(p, slide, t, i, total) {
    slide.background = { color: t.bg };
    // Layered geometric motifs per advanced theme
    slide.addShape(p.shapes.RECTANGLE, { x: 0, y: 0, w: 9.0, h: 0.11, fill: { color: t.accent }, line: { color: t.accent } });
    slide.addShape(p.shapes.RECTANGLE, { x: 9.0, y: 0, w: 4.33, h: 0.11, fill: { color: t.accent2 }, line: { color: t.accent2 } });

    if (t.pattern === 'editorial') {
        slide.addShape(p.shapes.RECTANGLE, { x: 0, y: 0, w: 0.16, h: 7.5, fill: { color: t.accent }, line: { color: t.accent } });
        slide.addShape(p.shapes.RECTANGLE, { x: 11.4, y: 0.11, w: 1.93, h: 0.9, fill: { color: t.accent, transparency: 90 }, line: { color: t.accent, transparency: 90 } });
    } else if (t.pattern === 'luxury') {
        slide.addShape(p.shapes.RECTANGLE, { x: 0.22, y: 0.24, w: 12.89, h: 7.02, fill: { color: t.bg, transparency: 100 }, line: { color: t.accent, width: 1, transparency: 55 } });
    } else if (t.pattern === 'blueprint' || t.pattern === 'frost') {
        slide.addShape(p.shapes.OVAL, { x: 11.2, y: -1.1, w: 3.3, h: 3.3, fill: { color: t.accent2, transparency: 85 }, line: { color: t.accent2, transparency: 85 } });
        slide.addShape(p.shapes.RECTANGLE, { x: 0.35, y: 0.3, w: 0.1, h: 0.42, fill: { color: t.accent2 }, line: { color: t.accent2 } });
    } else {
        slide.addShape(p.shapes.OVAL, { x: 11.1, y: -0.9, w: 3.1, h: 3.1, fill: { color: t.accent, transparency: 86 }, line: { color: t.accent, transparency: 86 } });
        slide.addShape(p.shapes.OVAL, { x: -1.1, y: 5.2, w: 2.8, h: 2.8, fill: { color: t.accent2, transparency: 88 }, line: { color: t.accent2, transparency: 88 } });
    }

    if (i === 0) {
        slide.addShape(p.shapes.RECTANGLE, { x: 0.65, y: 1.88, w: 2.4, h: 0.06, fill: { color: t.accent }, line: { color: t.accent } });
    }
    // Footer separator
    slide.addShape(p.shapes.RECTANGLE, { x: 0.65, y: 6.95, w: 12.03, h: 0.015, fill: { color: t.cardBorder }, line: { color: t.cardBorder } });
}

async function downloadNativePPTX() {
    const deck = AppState.currentDeck;
    if (!deck || typeof PptxGenJS === 'undefined') {
        showToast('PowerPoint library unavailable.', 'warn');
        return;
    }

    const visualMode = pptEl('ppt-visual-mode')?.value || 'smart';
    if (visualMode !== 'none' && deck.slides.some(s => !pptSafeImageSrc(s.image))) {
        await pptPopulateDeckVisuals(deck, visualMode);
    }

    const p = new PptxGenJS();
    p.layout = 'LAYOUT_WIDE';
    const themeKey = pptResolveTheme(deck.theme || pptTheme);
    const t = pptThemes[themeKey];
    const deckTitle = pptDecodeEntities(deck.title || 'Presentation');

    for (const [i, s] of deck.slides.entries()) {
        const slide = p.addSlide();
        pptDecoratePptxSlide(p, slide, t, i, deck.slides.length);

        const stageText = pptDecodeEntities(s.stage || `SLIDE ${i + 1}`).toUpperCase();
        slide.addShape(p.shapes.ROUNDED_RECTANGLE, {
            x: 0.65, y: 0.34, w: Math.min(4.8, Math.max(2.1, stageText.length * 0.12 + 0.6)), h: 0.36,
            fill: { color: t.card }, line: { color: t.accent, width: 1 }, rectRadius: 0.15
        });
        slide.addText(stageText, {
            x: 0.72, y: 0.34, w: 4.6, h: 0.36,
            fontSize: 10.5, fontFace: t.font, color: t.accent, bold: true, valign: 'middle'
        });

        slide.addText(pptDecodeEntities(s.title), {
            x: 0.65, y: 0.82, w: 12.0, h: 0.96,
            fontSize: i === 0 ? 31 : 27, fontFace: t.font, bold: true, color: t.fg, fit: 'shrink'
        });

        const imgData = pptSafeImageSrc(s.image);
        const layoutMode = pptSlideLayoutMode(i, deck.slides.length);
        const altSide = Boolean(imgData) && layoutMode === 'split-alt';

        if (imgData) {
            const textX = altSide ? 5.95 : 0.65;
            const imgX = altSide ? 0.65 : 7.75;
            const textW = 6.75;
            const imgW = 4.92;
            const imgH = 3.20;

            slide.addShape(p.shapes.ROUNDED_RECTANGLE, {
                x: textX, y: 2.0, w: textW, h: 3.72,
                fill: { color: t.card }, line: { color: t.cardBorder, width: 1 }, rectRadius: 0.12
            });
            slide.addText(
                (s.bullets || []).map(b => ({
                    text: pptDecodeEntities(b),
                    options: {
                        fontSize: 16.5, fontFace: t.font, color: t.fg,
                        bullet: { type: 'round', color: t.accent },
                        breakLine: true, paraSpaceAfter: 10
                    }
                })),
                { x: textX + 0.25, y: 2.16, w: textW - 0.5, h: 3.4, valign: 'mid', fit: 'shrink' }
            );

            slide.addShape(p.shapes.ROUNDED_RECTANGLE, {
                x: imgX - 0.06, y: 1.94, w: imgW + 0.12, h: imgH + 0.52,
                fill: { color: t.card }, line: { color: t.accent, width: 1.2 }, rectRadius: 0.12
            });
            if (imgData.startsWith('data:')) {
                slide.addImage({ data: imgData, x: imgX, y: 2.0, w: imgW, h: imgH });
            } else {
                slide.addImage({ path: imgData, x: imgX, y: 2.0, w: imgW, h: imgH });
            }
            if (s.imageCaption) {
                slide.addText(pptDecodeEntities(s.imageCaption), {
                    x: imgX, y: 2.0 + imgH + 0.04, w: imgW, h: 0.34,
                    fontSize: 9.5, fontFace: t.font, color: t.muted, align: 'center', fit: 'shrink'
                });
            }
        } else {
            slide.addShape(p.shapes.ROUNDED_RECTANGLE, {
                x: 0.65, y: 2.0, w: 12.03, h: 3.72,
                fill: { color: t.card }, line: { color: t.cardBorder, width: 1 }, rectRadius: 0.12
            });
            slide.addText(
                (s.bullets || []).map(b => ({
                    text: pptDecodeEntities(b),
                    options: {
                        fontSize: 19, fontFace: t.font, color: t.fg,
                        bullet: { type: 'round', color: t.accent },
                        breakLine: true, paraSpaceAfter: 12
                    }
                })),
                { x: 0.95, y: 2.2, w: 11.4, h: 3.3, valign: 'mid', fit: 'shrink' }
            );
        }

        // Takeaway banner
        slide.addShape(p.shapes.ROUNDED_RECTANGLE, {
            x: 0.65, y: 5.92, w: 12.03, h: 0.82,
            fill: { color: t.bg2 }, line: { color: t.cardBorder, width: 1 }, rectRadius: 0.08
        });
        slide.addShape(p.shapes.RECTANGLE, {
            x: 0.65, y: 5.92, w: 0.1, h: 0.82,
            fill: { color: t.accent }, line: { color: t.accent }
        });
        slide.addText(pptDecodeEntities(s.takeaway), {
            x: 0.9, y: 5.96, w: 11.6, h: 0.74,
            fontSize: 14, fontFace: t.font, bold: true, color: t.fg, valign: 'middle', fit: 'shrink'
        });

        // Footer metadata
        slide.addText(`${deckTitle}  •  ${t.name}`, {
            x: 0.65, y: 7.03, w: 9.5, h: 0.3,
            fontSize: 9.5, fontFace: t.font, color: t.muted
        });
        slide.addText(`${String(i + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`, {
            x: 11.2, y: 7.03, w: 1.48, h: 0.3,
            fontSize: 10, fontFace: t.font, bold: true, color: t.accent, align: 'right'
        });
        slide.addNotes(pptDecodeEntities(s.notes));
    }

    const slug = deckTitle
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'PrepSmart';
    const fileName = `${slug}_Presentation.pptx`;
    try {
        await p.writeFile({ fileName });
        showToast(`Downloaded ${fileName}`, 'success');
    } catch (e) {
        showToast('Export failed: ' + e.message, 'warn');
    }
}

/* Local-only PPT delivery measurements. No media is recorded or sent to the AI. */
const pptVisionRoot = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const pptFaceModel = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const pptRound = (n, d = 0) => Number(n.toFixed(d));
function pptPercentile(values, p) { if (!values.length) return null; const a = [...values].sort((x, y) => x - y); return a[Math.round((a.length - 1) * p)]; }
function pptPitch(samples, rate) {
    // Downsample for normalized autocorrelation; reject quiet or aperiodic frames.
    const step = Math.max(1, Math.floor(rate / 10000)), fs = rate / step, n = Math.floor(samples.length / step);
    const x = new Float32Array(n); let mean = 0;
    for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < step; k++) sum += samples[i * step + k]; x[i] = sum / step; mean += x[i]; } mean /= n;
    for (let i = 0; i < n; i++) x[i] -= mean;
    const min = Math.floor(fs / 500), max = Math.min(Math.ceil(fs / 70), Math.floor(n / 2)), corr = [];
    for (let lag = min; lag <= max; lag++) { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n - max; i++) { const a = x[i], b = x[i + lag]; ab += a * b; aa += a * a; bb += b * b; } corr[lag] = aa * bb > 1e-12 ? ab / Math.sqrt(aa * bb) : 0; }
    const best = Math.max(...corr.slice(min, max + 1)); if (best < .72) return null;
    for (let i = min + 1; i < max; i++) if (corr[i] >= Math.max(.72, best * .90) && corr[i] >= corr[i - 1] && corr[i] >= corr[i + 1]) return fs / i;
    return null;
}
function pptFreshMetrics() { return { audioSeconds: 0, quietSeconds: 0, quietRun: 0, longPauses: 0, pitches: [], levels: [], clipped: 0, activeFrames: 0, faceFrames: 0, visible: 0, centered: 0, smile: [], brow: [], mouth: [], previousFaceTime: null, previousAudioTime: null }; }
function pptReadAudio(m, now) {
    const s = m.metrics, a = m.analyser; if (!s || !a || m.audioContext.state !== 'running' || !m.stream?.getAudioTracks().some(t => t.readyState === 'live' && t.enabled && !t.muted)) return;
    const dt = s.previousAudioTime === null ? 0 : Math.min(.2, Math.max(0, (now - s.previousAudioTime) / 1000)); s.previousAudioTime = now; a.getFloatTimeDomainData(m.audioBuffer);
    let sum = 0, peak = 0; for (const v of m.audioBuffer) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
    const db = 20 * Math.log10(Math.max(1e-8, Math.sqrt(sum / m.audioBuffer.length))); s.audioSeconds += dt;
    if (db < -48) { s.quietSeconds += dt; s.quietRun += dt; return; }
    if (s.quietRun >= 2 && s.activeFrames > 0) s.longPauses++; s.quietRun = 0; s.activeFrames++; if (peak >= .98) s.clipped++;
    const f = pptPitch(m.audioBuffer, m.audioContext.sampleRate); s.levels.push(db); if (f !== null) s.pitches.push(f);
}
function pptReadFace(m, now) {
    const s = m.metrics, v = pptEl('ppt-camera'); if (!s || !m.faceModel || !m.stream?.getVideoTracks().some(t => t.readyState === 'live' && t.enabled && !t.muted) || v.readyState < 2 || v.currentTime === s.previousFaceTime) return;
    s.previousFaceTime = v.currentTime; const r = m.faceModel.detectForVideo(v, now); s.faceFrames++;
    const l = r.faceLandmarks?.[0]; if (!l) return; s.visible++;
    const n = l[1]; if (n && n.x > .2 && n.x < .8 && n.y > .15 && n.y < .85) s.centered++;
    const cats = r.faceBlendshapes?.[0]?.categories || [], map = Object.fromEntries(cats.map(c => [c.categoryName, c.score]));
    const mean = (...keys) => keys.every(k => Number.isFinite(map[k])) ? keys.reduce((a, k) => a + map[k], 0) / keys.length : null;
    for (const [arr, val] of [[s.smile, mean('mouthSmileLeft', 'mouthSmileRight')], [s.brow, mean('browInnerUp', 'browOuterUpLeft', 'browOuterUpRight')], [s.mouth, mean('jawOpen')]]) if (val !== null) arr.push(val);
}
function pptSummarize(s) {
    if (!s) return { voice: null, face: null }; const range = (a) => a.length >= 10 ? pptRound(pptPercentile(a, .9) - pptPercentile(a, .1), 2) : null;
    let voice = null, face = null;
    if (s.audioSeconds >= 3) { const reliable = s.pitches.length >= 15; voice = { sampledSeconds: pptRound(s.audioSeconds, 1), voicedSamples: s.pitches.length, quietPercent: pptRound(100 * s.quietSeconds / s.audioSeconds), longPauses: s.longPauses, clippedPercent: s.activeFrames ? pptRound(100 * s.clipped / s.activeFrames) : null, pitchHz: reliable ? pptRound(pptPercentile(s.pitches, .5)) : null, pitchVariation: reliable ? pptRound(12 * Math.log2(pptPercentile(s.pitches, .9) / pptPercentile(s.pitches, .1)), 1) : null, levelDb: s.levels.length >= 10 ? pptRound(pptPercentile(s.levels, .5), 1) : null, levelVariation: s.levels.length >= 10 ? pptRound(pptPercentile(s.levels, .9) - pptPercentile(s.levels, .1), 1) : null }; }
    if (s.faceFrames >= 10) face = { frames: s.faceFrames, visiblePercent: pptRound(100 * s.visible / s.faceFrames), centeredPercent: s.visible ? pptRound(100 * s.centered / s.visible) : null, smileVariation: range(s.smile), browVariation: range(s.brow), mouthVariation: range(s.mouth) };
    return { voice, face };
}
function pptDeliveryFeedback(delivery) {
    const { voice: v, face: f } = delivery, lines = [];
    if (v) { lines.push(`Voice: ${v.sampledSeconds}s sampled; quiet audio ${v.quietPercent}%; completed quiet gaps ≥2s: ${v.longPauses}.`); if (v.pitchHz !== null) { lines.push(`Pitch: median ${v.pitchHz} Hz; variation ${v.pitchVariation} semitones (10th–90th percentile).`); if (v.pitchVariation < 2) lines.push('Practice emphasizing key words with gentle pitch changes.'); } else lines.push('Not enough periodic voiced audio to estimate pitch.'); if(v.levelDb !== null){lines.push(`Relative microphone level: ${v.levelDb} dBFS; variation ${v.levelVariation} dB.`);if(v.levelDb < -35)lines.push('Check microphone distance and practise speaking clearly.');} if (v.clippedPercent >= 5) lines.push('Audio peaks may be clipping; reduce microphone gain or move back.'); if (v.longPauses >= 2) lines.push('Review the longer quiet gaps and use intentional pauses between ideas.'); } else lines.push('Voice: unavailable (needs at least 3 seconds of valid microphone sampling).');
    if (f) { lines.push(`Camera: face visible in ${f.visiblePercent}% of ${f.frames} sampled frames${f.centeredPercent === null ? '' : `; nose in central frame area ${f.centeredPercent}% of detected frames`}.`); if (f.smileVariation !== null && f.browVariation !== null && f.mouthVariation !== null) lines.push(`Observed facial movement (blendshape range, 0–1): smile ${f.smileVariation}, brow ${f.browVariation}, mouth ${f.mouthVariation}. These describe movement, not emotion or confidence.`); else lines.push('Insufficient tracked facial movement data.'); if (f.visiblePercent < 70) lines.push('Check lighting and camera position so your face remains visible.'); else if (f.centeredPercent < 70) lines.push('Adjust framing if useful; you do not need to stare at the camera.'); else if (f.smileVariation !== null && f.browVariation !== null) lines.push('Review whether your natural facial movements support key points. A neutral expression is also appropriate; no expression is required.'); } else lines.push('Camera: unavailable (needs at least 10 analyzed frames; check model loading and permissions).');
    return lines.join('\n');
}
function pptDeliveryStatus(m) { if (pptMock !== m) return; pptEl('ppt-delivery-status').textContent = `Camera analysis: ${m.faceStatus} | Voice analysis: ${m.audioStatus}. Raw media stays in this browser.`; }
async function pptLoadFace(m) { try { const { FaceLandmarker, FilesetResolver } = await import(pptVisionRoot + '/vision_bundle.mjs'); if (pptMock !== m) return; const wasm = await FilesetResolver.forVisionTasks(pptVisionRoot + '/wasm'); if (pptMock !== m) return; const model = await FaceLandmarker.createFromOptions(wasm, { baseOptions: { modelAssetPath: pptFaceModel, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true }); if (pptMock !== m) { model.close(); return; } m.faceModel = model; m.faceStatus = 'active'; } catch (e) { m.faceStatus = 'model unavailable (internet/CDN required)'; } pptDeliveryStatus(m); }
function pptStartDelivery(m) {
    if (m.stream?.getAudioTracks().length && m.audioContext) { try { m.audioSource = m.audioContext.createMediaStreamSource(m.stream); m.analyser = m.audioContext.createAnalyser(); m.analyser.fftSize = 2048; m.audioBuffer = new Float32Array(m.analyser.fftSize); m.audioSource.connect(m.analyser); m.audioStatus = m.audioContext.state === 'running' ? 'active' : 'click Resume voice analysis'; } catch (e) { m.audioStatus = 'unavailable'; } }
    if (m.stream?.getVideoTracks().length) { m.faceStatus = 'loading model'; pptLoadFace(m); } pptDeliveryStatus(m);
    m.deliveryTimer = setInterval(() => { if (pptMock !== m || !m.metrics || document.hidden) return; const now = performance.now(); if (m.analyser) { try { pptReadAudio(m, now); } catch (e) { m.analyser = null; m.audioStatus = 'sampling failed'; pptDeliveryStatus(m); } } if (m.faceModel && now - (m.lastFaceSample || 0) >= 250) { m.lastFaceSample = now; try { pptReadFace(m, now); } catch (e) { m.faceModel.close(); m.faceModel = null; m.faceStatus = 'sampling failed'; pptDeliveryStatus(m); } } }, 100);
}
async function pptResumeVoice() { const m = pptMock; if (!m?.audioContext || !m.analyser) return; try { await m.audioContext.resume(); m.audioStatus = m.audioContext.state === 'running' ? 'active' : 'unavailable'; } catch (e) { m.audioStatus = 'unavailable'; } pptDeliveryStatus(m); }
function pptStopDelivery(m) { clearInterval(m.deliveryTimer); if (m.faceModel) { try { m.faceModel.close(); } catch (e) { } m.faceModel = null; } if (m.audioSource) { try { m.audioSource.disconnect(); } catch (e) { } } if (m.audioContext && m.audioContext.state !== 'closed') m.audioContext.close().catch(() => { }); m.metrics = null; }
function pptDeliveryComparison(records, prior) { const mean = (arr) => arr.length ? pptRound(arr.reduce((a, b) => a + b, 0) / arr.length, 1) : null; const current = { pitchVariation: mean(records.map(r => r.delivery.voice?.pitchVariation).filter(Number.isFinite)), faceVisible: mean(records.map(r => r.delivery.face?.visiblePercent).filter(Number.isFinite)), quietPercent: mean(records.map(r => r.delivery.voice?.quietPercent).filter(Number.isFinite)) }; const lines = []; for (const [key, label, unit] of [['pitchVariation', 'Pitch variation', ' semitones'], ['faceVisible', 'Face visibility', ' percentage points'], ['quietPercent', 'Quiet audio', ' percentage points']]) if (Number.isFinite(current[key]) && Number.isFinite(prior?.[key])) { const d = pptRound(current[key] - prior[key], 1); lines.push(`${label} change: ${d > 0 ? '+' : ''}${d}${unit}`); } return { current, text: lines.length ? '\nDelivery changes from previous attempt (descriptive, not automatically improvements):\n' + lines.join('\n') : '' }; }

async function pptMockStart() {
    if (window.PrepStudy?.blocked('ppt')) return;
    if (!AppState.currentDeck || pptMock) return; stopAllSpeech(); pptCoaching = false;
    const m = { deck: AppState.currentDeck, idx: 0, records: [], stream: null, rec: null, metrics: null, faceStatus: 'unavailable', audioStatus: 'unavailable', ready: false, user: (AppState.currentUser?.id ? 'server:'+AppState.currentUser.id : AppState.currentUser?.email) || AppState.currentUser?.name || 'guest' }; pptMock = m;
    document.querySelector('.ppt-viewer-panel')?.classList.add('ppt-mock-fullscreen');
    pptEl('ppt-results').textContent = ''; pptEl('ppt-mock').hidden = false; pptEl('ppt-coach-status').textContent = ''; pptEl('ppt-mock-status').textContent = 'Requesting camera and microphone permissions…'; pptDeliveryStatus(m);
    // Create/resume context in the user gesture; separate device requests allow partial access.
    try { const C = window.AudioContext || window.webkitAudioContext; if (C) { m.audioContext = new C(); m.audioContext.resume().catch(() => { }); } } catch (e) { }
    m.stream = new MediaStream();
    for (const kind of ['video', 'audio']) { if (pptMock !== m) return; try { const stream = await navigator.mediaDevices.getUserMedia(kind === 'video' ? { video: { width: { ideal: 640 }, height: { ideal: 480 } } } : { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } }); if (pptMock !== m) { stream.getTracks().forEach(t => t.stop()); return; } stream.getTracks().forEach(t => m.stream.addTrack(t)); } catch (e) { if (pptMock !== m) return; } }
    pptEl('ppt-camera').srcObject = m.stream.getVideoTracks().length ? m.stream : null;
    if(m.stream.getVideoTracks().length) pptEl('ppt-camera').play().catch(()=>{});
    if(m.audioContext?.state==='suspended')m.audioContext.resume().catch(()=>{});
    m.ready = true;
    let cloud = pptEl('ppt-cloud-record');
    if(!cloud){cloud=document.createElement('button');cloud.id='ppt-cloud-record';cloud.type='button';cloud.className='btn btn-secondary';cloud.textContent='Record with Whisper';cloud.onclick=pptRecordCloud;pptEl('ppt-transcript').after(cloud);}
    cloud.hidden=!!window.PrepStudy?.limited();
    cloud.disabled=cloud.hidden||!window.PrepSpeech||!m.stream.getAudioTracks().length;
    pptStartDelivery(m); pptMockSlide();
}
function pptMockSlide() { const m = pptMock; if (!m?.ready) return; AppState.currentSlideIdx = m.idx; renderCurrentSlide(); pptEl('slide-dots').style.pointerEvents = 'none'; pptEl('ppt-transcript').value = ''; m.start = Date.now(); m.metrics = pptFreshMetrics(); pptEl('ppt-mock-status').textContent = `Present slide ${m.idx + 1} of ${m.deck.slides.length}. Speak naturally or type your response if speech recognition is unavailable. For delivery analysis, speak for at least a few seconds.`; const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (SR) { let r; try { r = new SR(); } catch (_) { pptEl('ppt-mock-status').textContent = 'Voice transcription could not initialize. Type your transcript; acoustic analysis can continue.'; return; } m.rec = r; r.lang = 'en-IN'; r.continuous = true; r.interimResults = true; let previousInterim = ''; r.onresult = e => { if (pptMock !== m || m.rec !== r) return; const field = pptEl('ppt-transcript'); if (previousInterim && field.value.endsWith(previousInterim)) field.value = field.value.slice(0,-previousInterim.length); let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) field.value += ' ' + e.results[i][0].transcript; else interim += ' ' + e.results[i][0].transcript; } previousInterim = interim; field.value += interim; }; r.onerror = () => { if (pptMock === m && m.rec === r) pptEl('ppt-mock-status').textContent = 'Speech recognition unavailable; type or correct your transcript. Acoustic analysis can continue independently.'; }; try { r.start(); } catch (e) { m.rec = null; pptEl('ppt-mock-status').textContent = 'Voice transcription could not start. Type or correct your transcript.'; } } else { pptEl('ppt-mock-status').textContent = 'Browser transcription unavailable. Type your transcript; acoustic analysis can continue.'; } }
async function pptRecordCloud(){
    const m=pptMock;if(!m?.ready||m.cloudRecording||!window.PrepSpeech||window.PrepStudy?.limited())return;
    const idx=m.idx,ctrl=new AbortController(),button=pptEl('ppt-cloud-record');
    m.cloudRecording=ctrl;button.disabled=true;
    if(m.rec){m.rec.onresult=m.rec.onerror=m.rec.onend=null;try{m.rec.abort();}catch(_){}m.rec=null;}
    pptEl('ppt-mock-status').textContent='Whisper recording: speak for up to 20 seconds after confirming.';
    try{
        const t=await window.PrepSpeech.record(m.stream,{duration:20,signal:ctrl.signal});
        if(pptMock!==m||m.idx!==idx||ctrl.signal.aborted)return;
        if(t){const field=pptEl('ppt-transcript');field.value=(field.value+' '+t).trim();}
        pptEl('ppt-mock-status').textContent=t?'Transcript ready. Review or record another segment.':'No new transcript. You can type or record again.';
    }catch(e){if(pptMock===m&&m.idx===idx)pptEl('ppt-mock-status').textContent=e.message+' You can type your transcript.';}
    finally{if(m.cloudRecording===ctrl)m.cloudRecording=null;if(pptMock===m&&m.idx===idx)button.disabled=false;}
}
function pptMockCancel() { const m = pptMock; m?.cloudRecording?.abort(); pptMock = null; document.querySelector('.ppt-viewer-panel')?.classList.remove('ppt-mock-fullscreen'); if (m) { if (m.rec) { m.rec.onresult = null; m.rec.onerror = null; try { m.rec.abort(); } catch (e) { } } pptStopDelivery(m); if (m.stream) m.stream.getTracks().forEach(t => t.stop()); } pptEl('ppt-camera').srcObject = null; pptEl('ppt-mock').hidden = true; pptEl('slide-dots').style.pointerEvents = ''; if (m) renderCurrentSlide(); }
async function pptMockNext() {
    const m = pptMock; if (!m?.ready) return; if(m.cloudRecording){showToast('Wait for Whisper transcription or cancel practice.','warn');return;} const transcript = pptEl('ppt-transcript').value.trim(); if (!transcript) { showToast('Provide your spoken transcript or typed response first.', 'warn'); return; } if (m.rec) { m.rec.onresult = null; m.rec.onerror = null; try { m.rec.abort(); } catch (e) { } m.rec = null; }
    m.records.push({ slide: m.deck.slides[m.idx], transcript, seconds: Math.max(1, (Date.now() - m.start) / 1000), delivery: pptSummarize(m.metrics) }); m.idx++; if (m.idx < m.deck.slides.length) { pptMockSlide(); return; }
    const out = pptEl('ppt-results');
    try {pptMockCancel();} catch(e){pptMock=null;document.querySelector('.ppt-viewer-panel')?.classList.remove('ppt-mock-fullscreen');}
    AppState.currentSlideIdx=0; try {renderCurrentSlide();} catch(e) {} const key = 'ppt-score:' + (AppState.currentUser?.name || 'guest') + ':' + m.deck.title; const deliveryKey = m.deck.imported ? null : 'ppt-delivery-v3:' + m.user + ':' + JSON.stringify(m.deck.slides.map(s => [s.title, s.bullets])); let prior = null, priorDelivery = null; try { if(deliveryKey){prior = localStorage.getItem(key); priorDelivery = JSON.parse(localStorage.getItem(deliveryKey) || 'null'); }} catch (e) { }
    let progressId; try { progressId = window.PrepProgress?.add(m.user, 'ppt', { detail: `${m.records.length} slides`, seconds: m.records.reduce((a, r) => a + r.seconds, 0), metrics: window.PrepProgress.delivery(m.records.map(r => r.delivery)) }); } catch(e) {} const comparison = pptDeliveryComparison(m.records, priorDelivery); try { if(deliveryKey)localStorage.setItem(deliveryKey, JSON.stringify(comparison.current)); } catch (e) { }
    const report = 'DELIVERY ANALYSIS (local measurements, not emotion or confidence scores)\n' + m.records.map((r, i) => `Slide ${i + 1}: ${r.slide.title}\n${pptDeliveryFeedback(r.delivery)}\nYour transcript: ${r.transcript}`).join('\n\n') + comparison.text;
    out.style.whiteSpace = 'pre-wrap'; out.textContent = 'Evaluating transcript…\n\n' + report; out.scrollIntoView({behavior:'smooth',block:'start'});
    try { const j = await pptRequest('evaluate', { records: m.records.map(({slide,transcript,seconds})=>({
        slide:{title:slide.title,bullets:slide.bullets?.slice(0,12).map(b=>b.slice(0,250)),takeaway:slide.takeaway},
        transcript,seconds})), ai_config: pptGetAIConfig() }); try { window.PrepProgress?.score(m.user, progressId, j.score); } catch(e) {} if (pptMock || AppState.currentDeck !== m.deck || ((AppState.currentUser?.id ? 'server:'+AppState.currentUser.id : AppState.currentUser?.email) || AppState.currentUser?.name || 'guest') !== m.user || out.textContent !== 'Evaluating transcript…\n\n' + report) return; try { if(deliveryKey)localStorage.setItem(key, String(j.score)); } catch (e) { } out.textContent = `Content score: ${j.score}/100 — ${j.score >= 80 ? 'Ready to present (content assessment)' : 'Keep practising'}\n${prior !== null ? 'Content score change from previous attempt: ' + (j.score - Number(prior)) + ' points\n' : ''}${j.feedback}\n\n${report}`; } catch (e) { if (!pptMock && AppState.currentDeck === m.deck && ((AppState.currentUser?.id ? 'server:'+AppState.currentUser.id : AppState.currentUser?.email) || AppState.currentUser?.name || 'guest') === m.user && out.textContent === 'Evaluating transcript…\n\n' + report) out.textContent = 'AI content evaluation unavailable: ' + e.message + '\n\n' + report; }
}

const pptOldSample = typeof loadSamplePPTTopic === 'function' ? loadSamplePPTTopic : null;
if (pptOldSample) {
    loadSamplePPTTopic = async function () {
        if (window.PrepDeck?.uploading()) return;
        pptSetGenStatus('', '');
        const res = pptOldSample.apply(this, arguments);
        if (AppState.currentDeck) {
            const vm = pptEl('ppt-visual-mode')?.value || 'smart';
            if (vm !== 'none') await pptPopulateDeckVisuals(AppState.currentDeck, vm);
            renderCurrentSlide();
        }
        return res;
    };
}

const pptOldNav = navigateTo;
navigateTo = function (id) {
    if (id !== 'ppt' && pptMock) pptMockCancel();
    if (id !== 'ppt') pptCoaching = false;
    // Preview sample deck on first visit without overwriting the user's blank input fields.
    if (id === 'ppt' && !window.PrepDeck?.uploading() && !AppState.currentDeck && typeof SamplePPTDecks !== 'undefined' && SamplePPTDecks.waste) {
        AppState.currentDeck = SamplePPTDecks.waste;
        AppState.currentSlideIdx = 0;
        const vm = pptEl('ppt-visual-mode')?.value || 'smart';
        if (vm !== 'none') {
            pptPopulateDeckVisuals(AppState.currentDeck, vm).then(() => {
                if (AppState.currentDeck === SamplePPTDecks.waste) renderCurrentSlide();
            });
        }
        renderCurrentSlide();
    }
    const res = pptOldNav(id);
    if (id === 'ppt') pptRefreshAIStatus();
    return res;
};

(() => {
    const saved = pptLoadSavedAIConfig();
    if (pptEl('ppt-provider-select')) pptEl('ppt-provider-select').value = saved.provider;
    if (pptEl('ppt-model-input')) pptEl('ppt-model-input').value = saved.model;
    if (pptEl('ppt-base-url-input')) pptEl('ppt-base-url-input').value = saved.base_url;
    if (pptEl('ppt-api-key-input')) pptEl('ppt-api-key-input').value = saved.api_key;
    pptSyncProviderFields();
    pptRenderThemeGrid();
    pptEl('ppt-provider-select')?.addEventListener('change', pptSyncProviderFields);
    pptEl('btn-save-ppt-ai')?.addEventListener('click', pptSaveAIConfig);
    pptEl('btn-reset-ppt-ai')?.addEventListener('click', pptResetAIConfig);
    pptEl('btn-ppt-refresh-img')?.addEventListener('click', pptRefreshCurrentSlideImage);
    pptEl('btn-ppt-remove-img')?.addEventListener('click', pptRemoveCurrentSlideImage);
    pptEl('ppt-slide-img-upload')?.addEventListener('change', e => {
        const f = e.target?.files?.[0];
        if (f) pptUploadSlideImage(f);
        if (e.target) e.target.value = '';
    });
    pptEl('ppt-slide-img-query')?.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            e.preventDefault();
            pptRefreshCurrentSlideImage();
        }
    });
    pptRefreshAIStatus();
})();

// Stop PPT-only capture when the document is being left.
window.addEventListener('pagehide', () => { if (pptMock) pptMockCancel(); });
