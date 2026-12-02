/**
 * Cosmos Rambler v3.0 — Voice + Built-in Gemini 4 Neon AI Studio
 * - Compact 44px draggable WebGL2 diamond-lattice orb + AI Studio trigger
 * - Built-in Gemini 4 Neon / Hydrogen / Carbon / 3.8 Flash AI Drawer (Puter.js User-Pays: $0 dev cost, per-user quota)
 * - Auto-Send vs. Review-First toggle for voice-to-AI workflow
 * - Strict Per-Account Dictionary & History Isolation (zero hardcoded personal names for anonymous/other users;
 *   owner dictionary loads ONLY when signed in as partofcosmmos@gmail.com)
 * - visualViewport Android keyboard docking + Hold-to-Talk (>360ms) + Tap-to-Toggle + Alt+R
 */
import { RamblerClient } from './rambler-sdk.js';
import { RamblerWaveRenderer } from './rambler-wave-gl.js';

const OWNER_EMAIL = 'partofcosmmos@gmail.com';
const OWNER_DEFAULT_DICT = [
  'Savantix',
  'PartOfCosmos',
  'Debanjan Biswas',
  'DualPlane',
  'Whisperian',
  'Cosmos Rambler',
];

const AI_MODELS = [
  { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon (Flagship)' },
  { id: 'google/gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Fast)' },
  { id: 'google/gemini-4-carbon', label: 'Gemini 4 Carbon (Code)' },
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
];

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
  gap: 5px;
  height: 46px;
  padding: 4px 6px 4px 4px;
  border-radius: 999px;
  background: rgba(14, 17, 23, 0.95);
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.13);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.08) inset;
  color: #eceff4;
  transition: border-color 180ms ease, box-shadow 180ms ease, padding 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.pill.expanded {
  gap: 8px;
  padding: 5px 8px 5px 5px;
}

.pill[data-state="LISTENING"] {
  border-color: rgba(59, 130, 246, 0.6);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(59, 130, 246, 0.28);
}

.pill[data-state="PAUSED"] {
  border-color: rgba(245, 158, 11, 0.55);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(245, 158, 11, 0.24);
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

.ai-pill-btn {
  height: 32px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(96, 165, 250, 0.34);
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.22), rgba(139, 92, 246, 0.22));
  color: #e0f2fe;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  transition: filter 140ms ease, border-color 140ms ease;
}
.ai-pill-btn:hover { filter: brightness(1.15); border-color: rgba(96, 165, 250, 0.6); }
.ai-pill-btn.active { background: #2563eb; border-color: #60a5fa; color: #fff; }

.meta {
  display: flex;
  flex-direction: column;
  min-width: 104px;
  max-width: 220px;
  padding-right: 4px;
}

.status-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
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
  max-width: 210px;
  line-height: 1.25;
}

.controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ctrl-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: rgba(255, 255, 255, 0.06);
  color: #cbd5e1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}
.ctrl-btn:hover { background: rgba(255, 255, 255, 0.15); color: #ffffff; border-color: rgba(255, 255, 255, 0.24); }
.ctrl-btn.done-btn { background: #3b82f6; border-color: transparent; color: #ffffff; }

.hidden { display: none !important; }

.panel {
  width: 356px;
  max-width: calc(100vw - 24px);
  max-height: min(540px, calc(100vh - 96px));
  background: rgba(13, 16, 22, 0.98);
  backdrop-filter: blur(24px) saturate(150%);
  -webkit-backdrop-filter: blur(24px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 16px;
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.62);
  color: #eceff4;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  user-select: text;
  touch-action: auto;
}

.p-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  gap: 8px;
}

.p-tabs {
  display: flex;
  gap: 4px;
}

.p-tab {
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.04);
  color: #94a3b8;
  font-size: 11px;
  font-weight: 600;
  padding: 4px 9px;
  border-radius: 999px;
  cursor: pointer;
}
.p-tab.active {
  background: rgba(59, 130, 246, 0.22);
  border-color: rgba(96, 165, 250, 0.45);
  color: #e0f2fe;
}

.acct-badge {
  font-size: 10px;
  color: #94a3b8;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.09);
  padding: 2px 7px;
  border-radius: 999px;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  background: rgba(255, 255, 255, 0.02);
}

.select-sm {
  background: #141923;
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  padding: 4px 7px;
  font-size: 11px;
  outline: none;
  max-width: 175px;
}

.mode-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  color: #cbd5e1;
  cursor: pointer;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  white-space: nowrap;
}
.mode-toggle.on {
  border-color: rgba(16, 185, 129, 0.5);
  background: rgba(16, 185, 129, 0.14);
  color: #a7f3d0;
}

.ai-feed {
  flex: 1;
  min-height: 170px;
  max-height: 290px;
  overflow-y: auto;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.msg {
  font-size: 12.5px;
  line-height: 1.5;
  padding: 8px 10px;
  border-radius: 11px;
  white-space: pre-wrap;
  word-break: break-word;
}
.msg.user {
  align-self: flex-end;
  max-width: 88%;
  background: rgba(59, 130, 246, 0.22);
  border: 1px solid rgba(96, 165, 250, 0.28);
  color: #f8fafc;
}
.msg.ai {
  align-self: flex-start;
  max-width: 96%;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
}
.msg-actions {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}
.msg-act {
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.05);
  color: #94a3b8;
  cursor: pointer;
}
.msg-act:hover { color: #fff; border-color: rgba(255, 255, 255, 0.25); }

.ai-composer {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 8px 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(9, 11, 16, 0.9);
}

.ai-input {
  flex: 1;
  min-height: 34px;
  max-height: 92px;
  resize: none;
  background: #141923;
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  padding: 7px 9px;
  font-family: inherit;
  font-size: 12px;
  outline: none;
}
.ai-input:focus { border-color: rgba(96, 165, 250, 0.55); }

.send-btn {
  height: 34px;
  padding: 0 11px;
  border-radius: 10px;
  border: none;
  background: #2563eb;
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}
.send-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.settings-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 360px;
  overflow-y: auto;
}

.d-label {
  font-size: 10.5px;
  font-weight: 600;
  color: #94a3b8;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  margin-bottom: 4px;
}

.d-row { display: flex; gap: 6px; }
.d-input {
  flex: 1;
  background: #141923;
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  padding: 6px 8px;
  font-size: 12px;
  outline: none;
}
.d-btn {
  background: #2563eb;
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.chips { display: flex; flex-wrap: wrap; gap: 5px; max-height: 76px; overflow-y: auto; }
.chip {
  font-size: 11px;
  color: #cbd5e1;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  padding: 2px 8px;
  cursor: pointer;
}
.chip:hover { border-color: rgba(239, 68, 68, 0.55); color: #fca5a5; }

.hist-list { display: flex; flex-direction: column; gap: 4px; max-height: 110px; overflow-y: auto; }
.hist-item {
  font-size: 11.5px;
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
.hist-item:hover { background: rgba(59, 130, 246, 0.14); border-color: rgba(96, 165, 250, 0.35); color: #fff; }

.toast {
  position: absolute;
  bottom: 56px;
  right: 0;
  padding: 6px 11px;
  border-radius: 8px;
  background: rgba(14, 17, 23, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #e2e8f0;
  font-size: 11.5px;
  white-space: nowrap;
  opacity: 0;
  transform: translateY(4px);
  pointer-events: none;
  transition: opacity 150ms ease, transform 150ms ease;
}
.toast.show { opacity: 1; transform: translateY(0); }
`;

function loadJsonLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function detectSignedInEmail() {
  try {
    if (typeof window.__COSMOS_USER_EMAIL__ === 'string' && window.__COSMOS_USER_EMAIL__.includes('@')) {
      return window.__COSMOS_USER_EMAIL__.trim().toLowerCase();
    }
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k.startsWith('firebase:authUser:')) {
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        if (parsed && typeof parsed.email === 'string' && parsed.email.includes('@')) {
          return parsed.email.trim().toLowerCase();
        }
      }
    }
  } catch {}
  return null;
}

function getBucketKey(prefix, email) {
  return `${prefix}:${email || 'guest'}`;
}

function loadAccountDictionary(email) {
  const key = getBucketKey('cosmos_rambler_dict_v3', email);
  const saved = loadJsonLS(key, null);
  if (Array.isArray(saved)) return saved;
  if (email === OWNER_EMAIL) return [...OWNER_DEFAULT_DICT];
  return [];
}

function saveAccountDictionary(email, words) {
  try {
    localStorage.setItem(getBucketKey('cosmos_rambler_dict_v3', email), JSON.stringify(words));
  } catch {}
}

function loadAccountHistory(email) {
  const saved = loadJsonLS(getBucketKey('cosmos_rambler_hist_v3', email), []);
  return Array.isArray(saved) ? saved : [];
}

function saveAccountHistory(email, hist) {
  try {
    localStorage.setItem(getBucketKey('cosmos_rambler_hist_v3', email), JSON.stringify(hist.slice(0, 8)));
  } catch {}
}

let puterLoadPromise = null;
function ensurePuterLoaded() {
  if (window.puter && window.puter.ai) return Promise.resolve(window.puter);
  if (puterLoadPromise) return puterLoadPromise;
  puterLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="js.puter.com/v2"]');
    if (existing) {
      const check = () => (window.puter && window.puter.ai ? resolve(window.puter) : setTimeout(check, 120));
      check();
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://js.puter.com/v2/';
    s.async = true;
    s.onload = () => (window.puter && window.puter.ai ? resolve(window.puter) : reject(new Error('Puter SDK loaded without AI API')));
    s.onerror = () => reject(new Error('Failed to load Puter.js Gemini 4 runtime'));
    document.head.appendChild(s);
  });
  return puterLoadPromise;
}

function readFieldContext(el) {
  if (!el || !document.contains(el)) return { surroundingText: '', hadText: false };
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    const v = String(el.value || '');
    return { surroundingText: v, hadText: v.trim().length > 0 };
  }
  if (el.isContentEditable) {
    const v = String(el.textContent || '');
    return { surroundingText: v, hadText: v.trim().length > 0 };
  }
  return { surroundingText: '', hadText: false };
}

function applyResultToField(el, text, { replaceAll = false } = {}) {
  if (!el || !document.contains(el)) return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    const val = el.value || '';
    let nextVal;
    let caret;
    if (replaceAll) {
      nextVal = text;
      caret = nextVal.length;
    } else {
      const start = el.selectionStart ?? val.length;
      const end = el.selectionEnd ?? val.length;
      const sep = start > 0 && !/\s$/.test(val.slice(0, start)) ? ' ' : '';
      nextVal = val.slice(0, start) + sep + text + val.slice(end);
      caret = start + sep.length + text.length;
    }
    if (setter) setter.call(el, nextVal);
    else el.value = nextVal;
    try { el.setSelectionRange(caret, caret); } catch {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (el.isContentEditable) {
    el.focus();
    if (replaceAll) {
      el.textContent = text;
    } else {
      const ok = document.execCommand?.('insertText', false, text + ' ');
      if (!ok) el.textContent = (el.textContent || '') + ' ' + text;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  return false;
}

export function mountRamblerWidget(opts = {}) {
  if (document.getElementById('cosmos-rambler-widget-host')) return null;

  const scriptEl = document.currentScript || document.querySelector('script[src*="rambler-widget.js"]');
  const baseDir = new URL('./', import.meta.url);

  let activeEmail = detectSignedInEmail();
  const wsUrl = opts.wsUrl || scriptEl?.dataset?.ws || 'wss://cosmos-rambler.partofcosmmos.workers.dev/ws/rambler';
  const fallbackHttpUrl = opts.fallbackHttpUrl || scriptEl?.dataset?.fallbackUrl || 'https://dualplane-groq-dict.partofcosmmos.workers.dev';
  const codecMode = opts.codecMode || scriptEl?.dataset?.codec || 'auto';
  const language = loadJsonLS('cosmos_rambler_lang', null) || opts.language || scriptEl?.dataset?.lang || 'en-IN';
  const workletUrl = opts.workletUrl || new URL('./rambler-worklet.js', baseDir).href;
  const workerUrl = opts.workerUrl || new URL('./rambler-bg-worker.js', baseDir).href;

  let biasingPhrases = loadAccountDictionary(activeEmail);
  let history = loadAccountHistory(activeEmail);
  let autoSend = loadJsonLS('cosmos_rambler_autosend', true);
  let aiModel = loadJsonLS('cosmos_rambler_ai_model', AI_MODELS[0].id);
  let aiMessages = [];
  let aiStreaming = false;
  let panelOpen = false;
  let activeTab = 'ai';

  const host = document.createElement('div');
  host.id = 'cosmos-rambler-widget-host';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>${WIDGET_CSS}</style>
    <div class="wrap">
      <div class="toast" id="toast"></div>

      <div class="panel hidden" id="panel">
        <div class="p-head">
          <div class="p-tabs">
            <button class="p-tab active" id="tabAi" type="button">Gemini 4 AI</button>
            <button class="p-tab" id="tabSettings" type="button">Voice &amp; Dict</button>
          </div>
          <span class="acct-badge" id="acctBadge" title="Isolated account scope">Guest</span>
        </div>

        <div id="paneAi">
          <div class="ai-toolbar">
            <select class="select-sm" id="modelSelect" title="Gemini 4 User-Pays Model">
              ${AI_MODELS.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}
            </select>
            <button class="mode-toggle" id="autoSendBtn" type="button" title="Toggle Auto-Send vs Review-First after voice capture">Auto-Send: ON</button>
          </div>

          <div class="ai-feed" id="aiFeed">
            <div class="msg ai">Tap the orb to speak straight to Gemini 4 Neon (free per-user quota via Puter.js). Toggle Auto-Send or Review-First above.</div>
          </div>

          <div class="ai-composer">
            <textarea class="ai-input" id="aiInput" rows="1" placeholder="Speak with orb or type to Gemini 4..."></textarea>
            <button class="send-btn" id="aiSendBtn" type="button">Send</button>
          </div>
        </div>

        <div id="paneSettings" class="settings-body hidden">
          <div>
            <div class="d-label">Language</div>
            <select class="select-sm" id="langSelect" style="width:100%;max-width:none;padding:6px 8px;">
              <option value="en-IN">English (India)</option>
              <option value="en-US">English (US)</option>
              <option value="en-GB">English (UK)</option>
              <option value="hi-IN">Hindi (India)</option>
              <option value="bn-IN">Bengali (India)</option>
            </select>
          </div>
          <div>
            <div class="d-label">Personal Dictionary (<span id="dictOwnerNote">Isolated</span>)</div>
            <div class="d-row">
              <input class="d-input" id="dictInput" type="text" placeholder="Add your own word or name..." />
              <button class="d-btn" id="dictAddBtn" type="button">Add</button>
            </div>
            <div class="chips" id="dictChips" style="margin-top:6px;"></div>
          </div>
          <div>
            <div class="d-label">Recent Dictations (tap to insert)</div>
            <div class="hist-list" id="histList"></div>
          </div>
        </div>
      </div>

      <div class="pill" id="pill" data-state="IDLE">
        <button class="orb-btn" id="orbBtn" type="button" title="Tap or Hold to speak · Drag to move · Alt+R">
          <canvas class="orb-canvas" id="orbCanvas"></canvas>
          <span class="orb-glyph">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
              <line x1="12" x2="12" y1="19" y2="22"/>
            </svg>
          </span>
        </button>

        <button class="ai-pill-btn" id="aiToggleBtn" type="button" title="Open Built-in Gemini 4 AI">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2L12 2Z"/></svg>
          <span>AI</span>
        </button>

        <div class="meta hidden" id="metaBox">
          <div class="status-row">
            <span id="statusLabel">Cosmos Rambler</span>
            <span class="bars hidden" id="bars"><span class="bar"></span><span class="bar"></span><span class="bar"></span><span class="bar"></span></span>
          </div>
          <div class="preview" id="previewText">Tap or hold · Alt+R</div>
        </div>

        <div class="controls hidden" id="ctrlBox">
          <button class="ctrl-btn hidden" id="pauseBtn" type="button" title="Pause / Resume">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
          </button>
          <button class="ctrl-btn done-btn hidden" id="doneBtn" type="button" title="Finish &amp; Send">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </button>
          <button class="ctrl-btn hidden" id="cancelBtn" type="button" title="Discard">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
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
    biasingPhrases,
  });

  const savedPos = loadJsonLS('cosmos_rambler_pos', null);
  if (savedPos && typeof savedPos.right === 'number' && typeof savedPos.bottom === 'number') {
    host.style.right = `${Math.max(10, Math.min(window.innerWidth - 96, savedPos.right))}px`;
    host.style.bottom = `${Math.max(12, Math.min(window.innerHeight - 64, savedPos.bottom))}px`;
  }

  let lastField = null;
  let fieldHadTextOnStart = false;
  let previewSR = null;

  const showToast = (msg) => {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove('show'), 2200);
  };

  const syncAccountScope = (nextEmail) => {
    const clean = (nextEmail && String(nextEmail).includes('@')) ? String(nextEmail).trim().toLowerCase() : null;
    if (clean === activeEmail && $('acctBadge').dataset.init === '1') return;
    activeEmail = clean;
    biasingPhrases = loadAccountDictionary(activeEmail);
    history = loadAccountHistory(activeEmail);
    client.biasingPhrases = biasingPhrases;
    $('acctBadge').dataset.init = '1';
    $('acctBadge').textContent = activeEmail ? activeEmail.split('@')[0] : 'Guest';
    $('acctBadge').title = activeEmail ? `Isolated account: ${activeEmail}` : 'Guest (isolated local dictionary)';
    $('dictOwnerNote').textContent = activeEmail ? activeEmail.split('@')[0] : 'Guest only';
    renderSettings();
  };

  window.addEventListener('cosmos-auth-changed', (e) => {
    syncAccountScope(e?.detail?.email || null);
  });
  // Poll once after page scripts hydrate Firebase auth
  setTimeout(() => syncAccountScope(detectSignedInEmail()), 1600);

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

  const renderSettings = () => {
    $('langSelect').value = client.language;
    const chips = $('dictChips');
    chips.innerHTML = '';
    if (!client.biasingPhrases.length) {
      chips.innerHTML = '<span style="font-size:11px;color:#64748b;">No personal terms added yet.</span>';
    } else {
      for (const w of client.biasingPhrases) {
        const el = document.createElement('span');
        el.className = 'chip';
        el.textContent = `${w} \u00D7`;
        el.title = 'Remove term';
        el.onclick = () => {
          client.biasingPhrases = client.biasingPhrases.filter((x) => x !== w);
          saveAccountDictionary(activeEmail, client.biasingPhrases);
          renderSettings();
        };
        chips.appendChild(el);
      }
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
          if (panelOpen && activeTab === 'ai') {
            $('aiInput').value = item;
            $('aiInput').focus();
          } else if (applyResultToField(lastField, item)) {
            showToast('Inserted from history');
          } else {
            try { await navigator.clipboard.writeText(item); showToast('Copied'); } catch {}
          }
        };
        hl.appendChild(b);
      }
    }
  };

  const syncAutoSendUI = () => {
    const b = $('autoSendBtn');
    b.classList.toggle('on', autoSend);
    b.textContent = autoSend ? 'Auto-Send: ON' : 'Review First';
  };

  const setPanel = (open, tab = activeTab) => {
    panelOpen = open;
    activeTab = tab;
    $('panel').classList.toggle('hidden', !open);
    $('aiToggleBtn').classList.toggle('active', open && tab === 'ai');
    $('tabAi').classList.toggle('active', tab === 'ai');
    $('tabSettings').classList.toggle('active', tab === 'settings');
    $('paneAi').classList.toggle('hidden', tab !== 'ai');
    $('paneSettings').classList.toggle('hidden', tab !== 'settings');
    if (open && tab === 'settings') renderSettings();
  };

  const appendMsg = (role, text) => {
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    const body = document.createElement('div');
    body.textContent = text;
    div.appendChild(body);
    if (role === 'ai') {
      const acts = document.createElement('div');
      acts.className = 'msg-actions';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'msg-act';
      copyBtn.textContent = 'Copy';
      copyBtn.onclick = async () => { try { await navigator.clipboard.writeText(body.textContent); showToast('Copied reply'); } catch {} };
      const insBtn = document.createElement('button');
      insBtn.type = 'button';
      insBtn.className = 'msg-act';
      insBtn.textContent = 'Insert';
      insBtn.onclick = () => {
        if (applyResultToField(lastField, body.textContent)) showToast('Inserted into page');
        else showToast('Focus a text field first');
      };
      acts.appendChild(copyBtn);
      acts.appendChild(insBtn);
      div.appendChild(acts);
    }
    const feed = $('aiFeed');
    feed.appendChild(div);
    feed.scrollTop = feed.scrollHeight;
    return body;
  };

  const sendToAI = async (promptText) => {
    const text = String(promptText || '').trim();
    if (!text || aiStreaming) return;
    setPanel(true, 'ai');
    $('aiInput').value = '';
    appendMsg('user', text);
    aiMessages.push({ role: 'user', content: text });
    const aiBody = appendMsg('ai', 'Connecting to ' + aiModel.replace('google/', '') + '...');
    aiStreaming = true;
    $('aiSendBtn').disabled = true;

    try {
      const puter = await ensurePuterLoaded();
      const stream = await puter.ai.chat(aiMessages.slice(-12), {
        model: aiModel,
        stream: true,
      });
      let full = '';
      aiBody.textContent = '';
      for await (const part of stream) {
        if (part?.text) {
          full += part.text;
          aiBody.textContent = full;
          $('aiFeed').scrollTop = $('aiFeed').scrollHeight;
        }
      }
      if (!full) full = '(Empty response)';
      aiBody.textContent = full;
      aiMessages.push({ role: 'assistant', content: full });
    } catch (err) {
      aiBody.textContent = `AI error: ${err?.message || err}. If Puter sign-in popup was blocked, allow popups and tap Send again.`;
    } finally {
      aiStreaming = false;
      $('aiSendBtn').disabled = false;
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
    setExpanded(active);
    $('pauseBtn').classList.toggle('hidden', !active);
    $('doneBtn').classList.toggle('hidden', !active);
    $('cancelBtn').classList.toggle('hidden', !active);
    $('bars').classList.toggle('hidden', state !== 'LISTENING');

    if (state === 'LISTENING') {
      $('statusLabel').textContent = 'Listening';
      $('previewText').textContent = client.fullText || 'Speak naturally...';
      $('pauseBtn').innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
      startInterimPreview();
    } else if (state === 'PAUSED') {
      stopInterimPreview();
      $('statusLabel').textContent = 'Paused';
      $('previewText').textContent = client.fullText || 'Paused · tap Resume';
      $('pauseBtn').innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
    } else if (state === 'FINISHING' || state === 'PAUSING') {
      stopInterimPreview();
      $('statusLabel').textContent = 'Refining...';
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
  });
  client.addEventListener('done', async (e) => {
    sync('IDLE');
    const isVoiceEdit = fieldHadTextOnStart && e.detail.editedHistory && (e.detail.intent === 'EDIT_HISTORY' || e.detail.intent === 'REWRITE');
    const text = (isVoiceEdit ? e.detail.editedHistory : e.detail.fullText || '').trim();
    if (!text) { showToast('Nothing heard'); return; }
    history = [text, ...history.filter((x) => x !== text)].slice(0, 8);
    saveAccountHistory(activeEmail, history);
    renderSettings();

    // Route 1: If built-in Gemini 4 AI panel is open OR no page input is focused -> route straight to Built-in Gemini 4 AI!
    const hasFocusedField = Boolean(lastField && document.contains(lastField));
    if (panelOpen || !hasFocusedField) {
      setPanel(true, 'ai');
      if (autoSend) {
        sendToAI(text);
      } else {
        $('aiInput').value = ($('aiInput').value ? $('aiInput').value + ' ' : '') + text;
        $('aiInput').focus();
        showToast('Review & tap Send');
      }
      return;
    }

    // Route 2: Focused external input (e.g. /ai/ chat composer or form)
    const applied = applyResultToField(lastField, text, { replaceAll: Boolean(isVoiceEdit) });
    if (applied) {
      showToast(isVoiceEdit ? 'Edited in place' : 'Inserted');
      if (autoSend && lastField.id === 'chatInput') {
        const form = lastField.closest('form');
        if (form) form.requestSubmit();
      }
    } else {
      try { await navigator.clipboard.writeText(text); showToast('Copied'); } catch {}
    }
  });
  client.addEventListener('error', (e) => showToast(`Relay: ${e.detail.message}`));

  $('pill').addEventListener('mousedown', (e) => e.preventDefault());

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
    if (!dragging && Math.hypot(dx, dy) > 8) { dragging = true; clearTimeout(holdTimer); }
    if (dragging) {
      const nextRight = Math.max(10, Math.min(window.innerWidth - 96, startRight - dx));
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

  $('orbBtn').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    setPanel(!(panelOpen && activeTab === 'settings'), 'settings');
  });

  $('aiToggleBtn').addEventListener('click', () => setPanel(!panelOpen, 'ai'));
  $('tabAi').addEventListener('click', () => setPanel(true, 'ai'));
  $('tabSettings').addEventListener('click', () => setPanel(true, 'settings'));

  $('modelSelect').value = aiModel;
  $('modelSelect').addEventListener('change', (e) => {
    aiModel = e.target.value;
    try { localStorage.setItem('cosmos_rambler_ai_model', JSON.stringify(aiModel)); } catch {}
    showToast(`Model: ${aiModel.replace('google/', '')}`);
  });

  $('autoSendBtn').addEventListener('click', () => {
    autoSend = !autoSend;
    try { localStorage.setItem('cosmos_rambler_autosend', JSON.stringify(autoSend)); } catch {}
    syncAutoSendUI();
    showToast(autoSend ? 'Auto-Send ON' : 'Review-First ON');
  });

  $('aiSendBtn').addEventListener('click', () => sendToAI($('aiInput').value));
  $('aiInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendToAI($('aiInput').value); }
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
    renderSettings();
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
    openAI: () => setPanel(true, 'ai'),
    openSettings: () => setPanel(true, 'settings'),
    setAccount: (email) => syncAccountScope(email),
    addWords: (...words) => {
      const merged = [...new Set([...client.biasingPhrases, ...words.map((w) => String(w).trim()).filter(Boolean)])];
      client.biasingPhrases = merged;
      saveAccountDictionary(activeEmail, merged);
      showToast(`Dictionary: ${merged.length} terms`);
      return merged;
    },
  };

  syncAutoSendUI();
  syncAccountScope(activeEmail);
  client.connect();
  sync('IDLE');
  return client;
}

if (typeof window !== 'undefined' && !window.__RAMBLER_NO_AUTO_MOUNT) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountRamblerWidget());
  else mountRamblerWidget();
}
