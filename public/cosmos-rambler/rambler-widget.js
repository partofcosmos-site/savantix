/**
 * Cosmos Rambler Floating Widget v1.2 (Studio-Grade Drop-In for Any Public HTTPS Website)
 * Works on Desktop (Chrome/Edge/Firefox/Safari) & Mobile (Android Chrome/Edge/Samsung Internet).
 *
 * Usage (1 line on partofcosmos.pages.dev, debanjanbiswas.pages.dev, savantix.pages.dev):
 *   <script type="module"
 *     src="https://partofcosmos.pages.dev/cosmos-rambler/web/rambler-widget.js"
 *     data-ws="wss://cosmos-rambler.deno.dev/ws/rambler"
 *     data-fallback-url="https://dualplane-groq-dict.partofcosmmos.workers.dev"
 *     data-dictionary="Savantix,PartOfCosmos,Debanjan Biswas,DualPlane,Whisperian,Cosmos Rambler"
 *     data-lang="en-IN"></script>
 *
 * Superpowers:
 *   - Native Google Rambler S3Request[1203] personal dictionary (biasing_phrases) + user_preferences
 *   - Live textbox context capture + in-place voice editing ("change Monday to Wednesday", "make it formal")
 *   - Dual-stream sub-second live partials + Gemini v3 final transcript
 *   - 100% Shadow DOM isolated + WebGL2 diamond-lattice orb + Android visualViewport keyboard docking
 */
import { RamblerClient } from './rambler-sdk.js';
import { RamblerWaveRenderer } from './rambler-wave-gl.js';

const WIDGET_CSS = `
:host {
  all: initial;
  position: fixed;
  z-index: 2147483646;
  left: 50%;
  bottom: 20px;
  transform: translateX(-50%);
  font-family: "Instrument Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
  touch-action: none;
  user-select: none;
}

.pill {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  padding: 5px 8px 5px 6px;
  border-radius: 999px;
  background: rgba(17, 20, 27, 0.94);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  border: 1px solid rgba(255, 255, 255, 0.11);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.06) inset;
  color: #eceff4;
  transition: border-color 180ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 180ms ease;
}

.pill[data-state="LISTENING"] {
  border-color: rgba(59, 130, 246, 0.45);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(59, 130, 246, 0.18);
}

.pill[data-state="PAUSED"] {
  border-color: rgba(245, 158, 11, 0.48);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(245, 158, 11, 0.18);
}

.orb-btn {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #0d1016;
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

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
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.5));
}

.meta {
  display: flex;
  flex-direction: column;
  min-width: 96px;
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

.preview {
  font-size: 11px;
  color: #98a2b3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
  line-height: 1.25;
}

.controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ctrl-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.10);
  background: rgba(255, 255, 255, 0.05);
  color: #cbd5e1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}

.ctrl-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.22);
}

.ctrl-btn.done-btn {
  background: #3b82f6;
  border-color: transparent;
  color: #ffffff;
}

.ctrl-btn.done-btn:hover {
  filter: brightness(1.1);
}

.hidden { display: none !important; }

.toast {
  position: absolute;
  bottom: 58px;
  left: 50%;
  transform: translateX(-50%) translateY(6px);
  background: rgba(17, 20, 27, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: #eceff4;
  font-size: 12px;
  padding: 6px 12px;
  border-radius: 8px;
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity 160ms ease, transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
.toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

@media (max-width: 520px) {
  .meta { max-width: 150px; }
  .preview { max-width: 145px; }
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
    if (replaceAll) {
      setFieldValueReactSafe(el, text, text.length);
      return true;
    }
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
    if (replaceAll) {
      el.textContent = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    const ok = document.execCommand ? document.execCommand('insertText', false, text) : false;
    if (!ok) {
      el.textContent = (el.textContent ? el.textContent + ' ' : '') + text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  }
  return false;
}

function loadDictionary(scriptEl, options) {
  const fromAttr = (scriptEl?.dataset?.dictionary || '').split(',').map((s) => s.trim()).filter(Boolean);
  let fromStorage = [];
  try {
    const raw = localStorage.getItem('cosmos_rambler_dict');
    if (raw) fromStorage = JSON.parse(raw);
  } catch {}
  return [...new Set([...(options.biasingPhrases || []), ...fromAttr, ...(Array.isArray(fromStorage) ? fromStorage : [])])];
}

export function mountRamblerWidget(options = {}) {
  if (document.getElementById('cosmos-rambler-widget-host')) return;

  const scriptEl = document.currentScript || document.querySelector('script[src*="rambler-widget.js"]');
  const baseUrl = scriptEl ? new URL(scriptEl.src, location.href) : new URL(location.href);
  const wsUrl = options.wsUrl || scriptEl?.dataset?.ws || `${baseUrl.protocol === 'https:' ? 'wss' : 'ws'}://${baseUrl.host}/ws/rambler`;
  const fallbackHttpUrl = options.fallbackHttpUrl || scriptEl?.dataset?.fallbackUrl || 'https://dualplane-groq-dict.partofcosmmos.workers.dev';
  const codecMode = options.codecMode || scriptEl?.dataset?.codec || 'auto';
  const language = options.language || scriptEl?.dataset?.lang || 'en-IN';
  const workletUrl = options.workletUrl || new URL('./rambler-worklet.js', baseUrl).href;
  const workerUrl = options.workerUrl || new URL('./rambler-bg-worker.js', baseUrl).href;
  const biasingPhrases = loadDictionary(scriptEl, options);
  const userPreferences = options.userPreferences || (scriptEl?.dataset?.prefs ? [scriptEl.dataset.prefs] : []);

  const host = document.createElement('div');
  host.id = 'cosmos-rambler-widget-host';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>${WIDGET_CSS}</style>
    <div class="toast" id="toast"></div>
    <div class="pill" id="pill" data-state="IDLE">
      <button class="orb-btn" id="orbBtn" title="Tap to dictate (Alt+R)" aria-label="Toggle Cosmos Rambler dictation">
        <canvas class="orb-canvas" id="orbCanvas" width="72" height="72"></canvas>
        <span class="orb-glyph" id="orbGlyph">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
            <line x1="12" x2="12" y1="19" y2="22"/>
          </svg>
        </span>
      </button>
      <div class="meta">
        <div class="status-row" id="statusLabel">Cosmos Rambler</div>
        <div class="preview" id="previewText">Tap to dictate anywhere</div>
      </div>
      <div class="controls">
        <button class="ctrl-btn hidden" id="pauseBtn" title="Pause / Resume" aria-label="Pause or resume">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
        </button>
        <button class="ctrl-btn done-btn hidden" id="doneBtn" title="Finish & Insert" aria-label="Finish and insert text">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </button>
        <button class="ctrl-btn hidden" id="cancelBtn" title="Discard" aria-label="Discard dictation">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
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

  let lastField = null;
  let fieldHadTextOnStart = false;

  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (t && t !== host && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
      lastField = t;
    }
  }, true);

  const repositionForViewport = () => {
    if (!window.visualViewport) return;
    const vv = window.visualViewport;
    const kbHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    host.style.bottom = `${Math.round(kbHeight + 18)}px`;
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', repositionForViewport);
    window.visualViewport.addEventListener('scroll', repositionForViewport);
  }
  window.addEventListener('orientationchange', () => setTimeout(repositionForViewport, 150));

  const showToast = (msg) => {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 2200);
  };

  const sync = (state) => {
    $('pill').setAttribute('data-state', state);
    wave.setMode(state, 'dark');
    const active = state !== 'IDLE';
    $('pauseBtn').classList.toggle('hidden', !active);
    $('doneBtn').classList.toggle('hidden', !active);
    $('cancelBtn').classList.toggle('hidden', !active);

    if (state === 'LISTENING') {
      $('statusLabel').textContent = 'Listening';
      $('previewText').textContent = client.fullText || 'Speak naturally Â· voice-edit or dictate';
      $('pauseBtn').innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
    } else if (state === 'PAUSED') {
      $('statusLabel').textContent = 'Paused';
      $('previewText').textContent = client.fullText || 'Segment saved Â· tap Resume';
      $('pauseBtn').innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
    } else if (state === 'FINISHING' || state === 'PAUSING') {
      $('statusLabel').textContent = 'Finalizing';
    } else {
      $('statusLabel').textContent = 'Cosmos Rambler';
      $('previewText').textContent = 'Tap to dictate anywhere';
    }
  };

  client.addEventListener('state', (e) => sync(e.detail.state));
  client.addEventListener('level', (e) => wave.feedLevel(e.detail.level));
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
    const applied = applyResultToField(lastField, text, { replaceAll: Boolean(isVoiceEdit) });
    if (applied) {
      showToast(isVoiceEdit ? 'Edited in place' : 'Inserted into field');
    } else {
      try { await navigator.clipboard.writeText(text); showToast('Copied to clipboard'); }
      catch { showToast('Dictation ready'); }
    }
  });
  client.addEventListener('error', (e) => showToast(`Relay error: ${e.detail.message}`));

  $('pill').addEventListener('mousedown', (e) => e.preventDefault());

  $('orbBtn').addEventListener('click', () => {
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
  $('pauseBtn').addEventListener('click', () => (client.state === 'PAUSED' ? client.resume() : client.pause()));
  $('doneBtn').addEventListener('click', () => client.stop());
  $('cancelBtn').addEventListener('click', () => client.discard());

  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      $('orbBtn').click();
    }
  });

  // Expose live helper API for adding personal dictionary words or style preferences on the fly
  window.CosmosRambler = {
    client,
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

  client.connect();
  sync('IDLE');
  return client;
}

if (typeof window !== 'undefined' && !window.__RAMBLER_NO_AUTO_MOUNT) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountRamblerWidget());
  else mountRamblerWidget();
}
