/**
 * Cosmos Rambler Floating Widget v2.0 (Studio-Grade Drop-In for Desktop & Android Chrome)
 * - Compact 44px draggable WebGL2 diamond-lattice orb when idle (never blocks mobile navbars!)
 * - Smooth expand-on-active studio pill with live RMS equalizer bars + hybrid zero-latency live preview
 * - Hold-to-Talk (>350ms press) OR Tap-to-Toggle OR Alt+R shortcut
 * - Inline Quick Drawer: Language selector, Personal Dictionary editor, and Last-5 History (1-tap insert/copy)
 * - visualViewport keyboard-aware docking (glides above Android virtual keyboard & survives rotation)
 * - React/Vue/Angular-safe native value setter + contenteditable insertion + in-place voice editing
 */
import { RamblerClient } from './rambler-sdk.js';
import { RamblerWaveRenderer } from './rambler-wave-gl.js';

const WIDGET_CSS = `
:host {
  all: initial;
  position: fixed;
  z-index: 2147483646;
  right: 18px;
  bottom: 20px;
  font-family: "Instrument Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
  touch-action: none;
  user-select: none;
}

.wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.pill {
  display: flex;
  align-items: center;
  gap: 0;
  height: 46px;
  padding: 4px;
  border-radius: 999px;
  background: rgba(14, 17, 23, 0.94);
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.08) inset;
  color: #eceff4;
  transition: border-color 180ms ease, box-shadow 180ms ease, padding 200ms cubic-bezier(0.16, 1, 0.3, 1), gap 200ms ease;
}

.pill.expanded {
  gap: 10px;
  padding: 5px 8px 5px 6px;
}

.pill[data-state="LISTENING"] {
  border-color: rgba(59, 130, 246, 0.55);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(59, 130, 246, 0.25);
}

.pill[data-state="PAUSED"] {
  border-color: rgba(245, 158, 11, 0.55);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(245, 158, 11, 0.22);
}

.orb-btn {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #0b0e14;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 140ms ease;
}

.orb-btn:active { transform: scale(0.94); }

.orb-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

.orb-glyph {
  position: relative;
  z-index: 2;
  color: #ffffff;
  display: inline-flex;
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.55));
}

.meta {
  display: flex;
  flex-direction: column;
  min-width: 108px;
  max-width: 240px;
  padding-right: 4px;
}

.status-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: #eceff4;
  line-height: 1.2;
}

.bars {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 12px;
}
.bar {
  width: 2px;
  height: 4px;
  border-radius: 2px;
  background: #60a5fa;
  transition: height 75ms ease;
}

.preview {
  font-size: 11px;
  color: #98a2b3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 225px;
  line-height: 1.25;
}

.controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ctrl-btn {
  width: 31px;
  height: 31px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.10);
  background: rgba(255, 255, 255, 0.06);
  color: #cbd5e1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}
.ctrl-btn:hover { background: rgba(255, 255, 255, 0.14); color: #ffffff; border-color: rgba(255, 255, 255, 0.22); }
.ctrl-btn.done-btn { background: #3b82f6; border-color: transparent; color: #ffffff; }
.ctrl-btn.done-btn:hover { filter: brightness(1.1); }

.hidden { display: none !important; }

.drawer {
  width: 278px;
  max-width: calc(100vw - 28px);
  background: rgba(14, 17, 23, 0.97);
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 14px;
  padding: 12px;
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
  color: #eceff4;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.d-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  color: #e2e8f0;
}

.d-badge {
  font-size: 10px;
  font-weight: 500;
  color: #60a5fa;
  background: rgba(59, 130, 246, 0.14);
  border: 1px solid rgba(59, 130, 246, 0.28);
  padding: 2px 7px;
  border-radius: 999px;
}

.d-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.d-label {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #94a3b8;
  margin-bottom: 4px;
}

.d-select, .d-input {
  width: 100%;
  box-sizing: border-box;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  color: #f8fafc;
  font-size: 12px;
  padding: 6px 8px;
  outline: none;
  font-family: inherit;
}
.d-select option { background: #0f131a; color: #f8fafc; }

.d-add {
  background: #3b82f6;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-height: 68px;
  overflow-y: auto;
}
.chip {
  font-size: 11px;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
  border-radius: 999px;
  padding: 2px 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}
.chip:hover { border-color: rgba(248, 113, 113, 0.5); color: #fca5a5; }

.hist {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 92px;
  overflow-y: auto;
}
.hist-item {
  font-size: 11px;
  color: #cbd5e1;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
  border-radius: 8px;
  padding: 5px 8px;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hist-item:hover { background: rgba(59, 130, 246, 0.14); border-color: rgba(59, 130, 246, 0.35); color: #fff; }

.toast {
  background: rgba(14, 17, 23, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #eceff4;
  font-size: 11.5px;
  padding: 5px 11px;
  border-radius: 8px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transform: translateY(4px);
  transition: opacity 150ms ease, transform 150ms ease;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
}
.toast.show { opacity: 1; transform: translateY(0); }

@media (max-width: 520px) {
  .meta { max-width: 155px; }
  .preview { max-width: 150px; }
}
`;

function readFieldContext(el) {
  if (!el) return { surroundingText: '', hadText: false };
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    const val = (el.value || '').trim();
    return { surroundingText: val.slice(-2000), hadText: val.length > 0 };
  }
  if (el.isContentEditable) {
    const val = (el.innerText || el.textContent || '').trim();
    return { surroundingText: val.slice(-2000), hadText: val.length > 0 };
  }
  return { surroundingText: '', hadText: false };
}

function setFieldValueReactSafe(el, nextVal, caretPos = nextVal.length) {
  const tag = (el.tagName || '').toUpperCase();
  const proto = tag === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, nextVal);
  else el.value = nextVal;
  try { el.setSelectionRange(caretPos, caretPos); } catch {}
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function applyResultToField(el, text, { replaceAll = false } = {}) {
  if (!el || !text) return false;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    if (replaceAll) { setFieldValueReactSafe(el, text, text.length); return true; }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const before = el.value.slice(0, start);
    const after = el.value.slice(end);
    const sep = before && !/\s$/.test(before) ? ' ' : '';
    const nextVal = before + sep + text + after;
    setFieldValueReactSafe(el, nextVal, (before + sep + text).length);
    return true;
  }
  if (el.isContentEditable) {
    el.focus();
    if (replaceAll) { el.textContent = text; el.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    const ok = document.execCommand ? document.execCommand('insertText', false, text) : false;
    if (!ok) { el.textContent = (el.textContent ? el.textContent + ' ' : '') + text; el.dispatchEvent(new Event('input', { bubbles: true })); }
    return true;
  }
  return false;
}

function loadJsonLS(key, fallback) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch { return fallback; }
}

export function mountRamblerWidget(options = {}) {
  if (document.getElementById('cosmos-rambler-widget-host')) return;

  const scriptEl = document.currentScript || document.querySelector('script[src*="rambler-widget.js"]');
  const baseUrl = scriptEl ? new URL(scriptEl.src, location.href) : new URL(location.href);
  const wsUrl = options.wsUrl || scriptEl?.dataset?.ws || `${baseUrl.protocol === 'https:' ? 'wss' : 'ws'}://${baseUrl.host}/ws/rambler`;
  const fallbackHttpUrl = options.fallbackHttpUrl || scriptEl?.dataset?.fallbackUrl || 'https://dualplane-groq-dict.partofcosmmos.workers.dev';
  const codecMode = options.codecMode || scriptEl?.dataset?.codec || 'auto';
  const savedLang = loadJsonLS('cosmos_rambler_lang', null);
  const language = options.language || savedLang || scriptEl?.dataset?.lang || 'en-IN';
  const workletUrl = options.workletUrl || new URL('./rambler-worklet.js', baseUrl).href;
  const workerUrl = options.workerUrl || new URL('./rambler-bg-worker.js', baseUrl).href;

  const fromAttr = (scriptEl?.dataset?.dictionary || '').split(',').map((s) => s.trim()).filter(Boolean);
  const fromLS = loadJsonLS('cosmos_rambler_dict', []);
  const biasingPhrases = [...new Set([...(options.biasingPhrases || []), ...fromAttr, ...(Array.isArray(fromLS) ? fromLS : [])])];
  const userPreferences = options.userPreferences || (scriptEl?.dataset?.prefs ? [scriptEl.dataset.prefs] : []);
  let history = loadJsonLS('cosmos_rambler_hist', []);

  const host = document.createElement('div');
  host.id = 'cosmos-rambler-widget-host';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>${WIDGET_CSS}</style>
    <div class="wrap">
      <div class="toast" id="toast"></div>
      <div class="drawer hidden" id="drawer">
        <div class="d-head">
          <span>Cosmos Rambler</span>
          <span class="d-badge" id="engineBadge">Edge Ready</span>
        </div>
        <div>
          <div class="d-label">Language</div>
          <select class="d-select" id="langSelect">
            <option value="en-IN">English (India)</option>
            <option value="en-US">English (US)</option>
            <option value="en-GB">English (UK)</option>
            <option value="hi-IN">Hindi (India)</option>
            <option value="bn-IN">Bengali (India)</option>
          </select>
        </div>
        <div>
          <div class="d-label">Personal Dictionary (Native Biasing)</div>
          <div class="d-row">
            <input class="d-input" id="dictInput" placeholder="Add word (e.g. Savantix)" />
            <button class="d-add" id="dictAddBtn" type="button">Add</button>
          </div>
          <div class="chips" id="dictChips" style="margin-top:6px;"></div>
        </div>
        <div>
          <div class="d-label">Recent Dictations (Tap to Insert / Copy)</div>
          <div class="hist" id="histList"></div>
        </div>
      </div>

      <div class="pill" id="pill" data-state="IDLE">
        <button class="orb-btn" id="orbBtn" title="Tap or Hold to dictate (Alt+R) · Drag to move" aria-label="Cosmos Rambler dictation">
          <canvas class="orb-canvas" id="orbCanvas" width="76" height="76"></canvas>
          <span class="orb-glyph" id="orbGlyph">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" x2="12" y1="19" y2="22"/>
            </svg>
          </span>
        </button>
        <div class="meta hidden" id="metaBox">
          <div class="status-row">
            <span id="statusLabel">Cosmos Rambler</span>
            <span class="bars hidden" id="bars">
              <span class="bar"></span><span class="bar"></span><span class="bar"></span><span class="bar"></span>
            </span>
          </div>
          <div class="preview" id="previewText">Tap or hold · Alt+R</div>
        </div>
        <div class="controls hidden" id="ctrlBox">
          <button class="ctrl-btn hidden" id="pauseBtn" title="Pause / Resume" aria-label="Pause or resume">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
          </button>
          <button class="ctrl-btn done-btn hidden" id="doneBtn" title="Finish & Insert" aria-label="Finish and insert">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </button>
          <button class="ctrl-btn hidden" id="cancelBtn" title="Discard" aria-label="Discard">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          <button class="ctrl-btn" id="menuBtn" title="Dictionary & Language" aria-label="Dictionary and settings">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="14" y2="18"/></svg>
          </button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(host);

  const $ = (id) => shadow.getElementById(id);
  const wave = new RamblerWaveRenderer($('orbCanvas'));
  const client = new RamblerClient({
    wsUrl, fallbackHttpUrl, codecMode, language, workletUrl, workerUrl,
    biasingPhrases, userPreferences,
  });

  // Restore saved orb position if user dragged it
  const savedPos = loadJsonLS('cosmos_rambler_pos', null);
  if (savedPos && typeof savedPos.right === 'number' && typeof savedPos.bottom === 'number') {
    host.style.right = `${Math.max(10, Math.min(window.innerWidth - 64, savedPos.right))}px`;
    host.style.bottom = `${Math.max(12, Math.min(window.innerHeight - 64, savedPos.bottom))}px`;
  }

  let lastField = null;
  let fieldHadTextOnStart = false;
  let drawerOpen = false;
  let previewSR = null;

  // Hybrid zero-latency browser interim preview while Nova-3 / S3Bidi captures audio
  const startInterimPreview = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    try {
      stopInterimPreview();
      const sr = new SR();
      sr.lang = client.language;
      sr.continuous = true;
      sr.interimResults = true;
      sr.onresult = (ev) => {
        if (client.state !== 'LISTENING') return;
        let t = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) t += ev.results[i][0].transcript;
        if (t.trim()) $('previewText').textContent = (client.fullText ? client.fullText + ' ' : '') + t.trim();
      };
      sr.onerror = () => {};
      sr.start();
      previewSR = sr;
    } catch {}
  };
  const stopInterimPreview = () => {
    if (previewSR) { try { previewSR.stop(); } catch {} previewSR = null; }
  };

  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (t && t !== host && !host.contains(t) && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
      lastField = t;
    }
  }, true);

  // Android / iOS keyboard-aware docking via visualViewport
  const repositionForViewport = () => {
    if (!window.visualViewport) return;
    const vv = window.visualViewport;
    const kbHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    const baseBottom = savedPos?.bottom ?? 20;
    host.style.bottom = `${Math.round(kbHeight > 40 ? kbHeight + 14 : baseBottom)}px`;
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', repositionForViewport);
    window.visualViewport.addEventListener('scroll', repositionForViewport);
  }
  window.addEventListener('orientationchange', () => setTimeout(repositionForViewport, 160));

  const showToast = (msg) => {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove('show'), 2100);
  };

  const renderDrawer = () => {
    $('langSelect').value = client.language;
    const chips = $('dictChips');
    chips.innerHTML = '';
    for (const w of client.biasingPhrases) {
      const el = document.createElement('span');
      el.className = 'chip';
      el.textContent = `${w} ×`;
      el.title = 'Remove term';
      el.onclick = () => {
        client.biasingPhrases = client.biasingPhrases.filter((x) => x !== w);
        try { localStorage.setItem('cosmos_rambler_dict', JSON.stringify(client.biasingPhrases)); } catch {}
        renderDrawer();
      };
      chips.appendChild(el);
    }
    const hl = $('histList');
    hl.innerHTML = '';
    if (!history.length) {
      hl.innerHTML = '<div style="font-size:11px;color:#64748b;">No dictations yet</div>';
    } else {
      for (const item of history.slice(0, 5)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hist-item';
        b.textContent = item;
        b.onclick = async () => {
          if (applyResultToField(lastField, item)) showToast('Inserted from history');
          else { try { await navigator.clipboard.writeText(item); showToast('Copied from history'); } catch {} }
        };
        hl.appendChild(b);
      }
    }
  };

  const setExpanded = (open) => {
    $('pill').classList.toggle('expanded', open);
    $('metaBox').classList.toggle('hidden', !open);
    $('ctrlBox').classList.toggle('hidden', !open);
  };

  const sync = (state) => {
    $('pill').setAttribute('data-state', state);
    wave.setMode(state, 'dark');
    const active = state !== 'IDLE';
    setExpanded(active || drawerOpen);
    $('pauseBtn').classList.toggle('hidden', !active);
    $('doneBtn').classList.toggle('hidden', !active);
    $('cancelBtn').classList.toggle('hidden', !active);
    $('bars').classList.toggle('hidden', state !== 'LISTENING');

    if (state === 'LISTENING') {
      $('statusLabel').textContent = 'Listening';
      $('previewText').textContent = client.fullText || 'Speak naturally…';
      $('pauseBtn').innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
      startInterimPreview();
    } else if (state === 'PAUSED') {
      stopInterimPreview();
      $('statusLabel').textContent = 'Paused';
      $('previewText').textContent = client.fullText || 'Segment saved · tap Resume';
      $('pauseBtn').innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
    } else if (state === 'FINISHING' || state === 'PAUSING') {
      stopInterimPreview();
      $('statusLabel').textContent = 'Refining…';
    } else {
      stopInterimPreview();
      $('statusLabel').textContent = 'Cosmos Rambler';
      $('previewText').textContent = 'Tap or hold · Alt+R';
    }
  };

  const barEls = [...shadow.querySelectorAll('.bar')];
  client.addEventListener('state', (e) => sync(e.detail.state));
  client.addEventListener('level', (e) => {
    wave.feedLevel(e.detail.level);
    const lv = Math.min(1, (e.detail.level || 0) * 5.5);
    barEls.forEach((b, idx) => {
      const h = Math.round(3 + lv * (idx % 2 === 0 ? 9 : 11) * (0.7 + 0.3 * Math.sin(Date.now() / 90 + idx)));
      b.style.height = `${Math.max(3, Math.min(13, h))}px`;
    });
  });
  client.addEventListener('partial', (e) => {
    $('previewText').textContent = (client.fullText ? client.fullText + ' ' : '') + e.detail.text;
  });
  client.addEventListener('segment', (e) => {
    $('previewText').textContent = e.detail.fullText;
    if (e.detail.stats?.engine) $('engineBadge').textContent = e.detail.stats.engine;
  });
  client.addEventListener('done', async (e) => {
    sync('IDLE');
    const isVoiceEdit = fieldHadTextOnStart && e.detail.editedHistory && (e.detail.intent === 'EDIT_HISTORY' || e.detail.intent === 'REWRITE');
    const text = (isVoiceEdit ? e.detail.editedHistory : e.detail.fullText || '').trim();
    if (!text) { showToast('Nothing heard'); return; }
    history = [text, ...history.filter((x) => x !== text)].slice(0, 8);
    try { localStorage.setItem('cosmos_rambler_hist', JSON.stringify(history)); } catch {}
    renderDrawer();
    const applied = applyResultToField(lastField, text, { replaceAll: Boolean(isVoiceEdit) });
    if (applied) {
      showToast(isVoiceEdit ? 'Edited in place' : 'Inserted');
    } else {
      try { await navigator.clipboard.writeText(text); showToast('Copied to clipboard'); }
      catch { showToast('Dictation ready'); }
    }
  });
  client.addEventListener('error', (e) => showToast(`Relay: ${e.detail.message}`));

  // Prevent pill taps from stealing focus away from host page input
  $('pill').addEventListener('mousedown', (e) => e.preventDefault());

  // Draggable orb + Hold-to-Talk (>350ms) + Tap-to-Toggle
  let ptrDown = false, dragging = false, holdTriggered = false, startX = 0, startY = 0, startRight = 18, startBottom = 20, holdTimer = null;
  $('orbBtn').addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    ptrDown = true; dragging = false; holdTriggered = false;
    startX = e.clientX; startY = e.clientY;
    const rect = host.getBoundingClientRect();
    startRight = window.innerWidth - rect.right;
    startBottom = window.innerHeight - rect.bottom;
    $('orbBtn').setPointerCapture(e.pointerId);
    if (client.state === 'IDLE') {
      holdTimer = setTimeout(() => {
        if (ptrDown && !dragging) {
          holdTriggered = true;
          const ctx = readFieldContext(lastField);
          fieldHadTextOnStart = ctx.hadText;
          client.start({ surroundingText: ctx.surroundingText }).catch((err) => showToast(err.message));
        }
      }, 360);
    }
  });

  $('orbBtn').addEventListener('pointermove', (e) => {
    if (!ptrDown) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!dragging && Math.hypot(dx, dy) > 8) {
      dragging = true;
      clearTimeout(holdTimer);
    }
    if (dragging) {
      const nextRight = Math.max(10, Math.min(window.innerWidth - 60, startRight - dx));
      const nextBottom = Math.max(12, Math.min(window.innerHeight - 60, startBottom - dy));
      host.style.right = `${Math.round(nextRight)}px`;
      host.style.bottom = `${Math.round(nextBottom)}px`;
    }
  });

  $('orbBtn').addEventListener('pointerup', () => {
    clearTimeout(holdTimer);
    if (!ptrDown) return;
    ptrDown = false;
    if (dragging) {
      const rect = host.getBoundingClientRect();
      try { localStorage.setItem('cosmos_rambler_pos', JSON.stringify({ right: Math.round(window.innerWidth - rect.right), bottom: Math.round(window.innerHeight - rect.bottom) })); } catch {}
      return;
    }
    if (holdTriggered) {
      if (client.state === 'LISTENING') client.stop();
      return;
    }
    // Normal tap
    if (client.state === 'IDLE') {
      const ctx = readFieldContext(lastField);
      fieldHadTextOnStart = ctx.hadText;
      client.start({ surroundingText: ctx.surroundingText }).catch((err) => showToast(err.message));
    } else if (client.state === 'LISTENING') {
      client.stop();
    } else if (client.state === 'PAUSED') {
      client.resume();
    }
  });

  // Right-click orb opens dictionary/language drawer even when idle
  $('orbBtn').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    drawerOpen = !drawerOpen;
    $('drawer').classList.toggle('hidden', !drawerOpen);
    setExpanded(client.state !== 'IDLE' || drawerOpen);
    if (drawerOpen) renderDrawer();
  });

  $('menuBtn').addEventListener('click', () => {
    drawerOpen = !drawerOpen;
    $('drawer').classList.toggle('hidden', !drawerOpen);
    setExpanded(client.state !== 'IDLE' || drawerOpen);
    if (drawerOpen) renderDrawer();
  });
  $('pauseBtn').addEventListener('click', () => (client.state === 'PAUSED' ? client.resume() : client.pause()));
  $('doneBtn').addEventListener('click', () => client.stop());
  $('cancelBtn').addEventListener('click', () => client.discard());

  $('langSelect').addEventListener('change', (e) => {
    client.language = e.target.value;
    try { localStorage.setItem('cosmos_rambler_lang', JSON.stringify(client.language)); } catch {}
    showToast(`Language: ${client.language}`);
  });
  $('dictAddBtn').addEventListener('click', () => {
    const val = ($('dictInput').value || '').trim();
    if (!val) return;
    $('dictInput').value = '';
    window.CosmosRambler.addWords(val);
    renderDrawer();
  });
  $('dictInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('dictAddBtn').click(); });

  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      if (client.state === 'IDLE') {
        const ctx = readFieldContext(lastField);
        fieldHadTextOnStart = ctx.hadText;
        client.start({ surroundingText: ctx.surroundingText }).catch((err) => showToast(err.message));
      } else if (client.state === 'LISTENING') client.stop();
      else if (client.state === 'PAUSED') client.resume();
    }
  });

  window.CosmosRambler = {
    client,
    openSettings: () => { drawerOpen = true; $('drawer').classList.remove('hidden'); setExpanded(true); renderDrawer(); },
    addWords: (...words) => {
      const merged = [...new Set([...client.biasingPhrases, ...words.map((w) => String(w).trim()).filter(Boolean)])];
      client.biasingPhrases = merged;
      try { localStorage.setItem('cosmos_rambler_dict', JSON.stringify(merged)); } catch {}
      showToast(`Dictionary: ${merged.length} terms`);
      return merged;
    },
    setPreferences: (...prefs) => {
      client.userPreferences = prefs.filter(Boolean);
      showToast(client.userPreferences.length ? 'Style rule active' : 'Default style');
    },
  };

  renderDrawer();
  client.connect();
  sync('IDLE');
  return client;
}

if (typeof window !== 'undefined' && !window.__RAMBLER_NO_AUTO_MOUNT) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountRamblerWidget());
  else mountRamblerWidget();
}
