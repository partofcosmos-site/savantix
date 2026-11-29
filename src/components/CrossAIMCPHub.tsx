import React, { useState, useEffect, useCallback } from 'react';
import {
  Network,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  Send,
  Brain,
  FileText,
  Cpu,
  Cloud,
  KeyRound,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { registerSavantixWebMCP, WebMCPStatus } from '../utils/webmcpBridge';

interface StudyEntry {
  id: string;
  source_ai: string;
  subject: string;
  topic: string;
  duration_min: number;
  summary: string;
  weak_spots: string[];
  confidence: number;
  created_at: string;
}

interface WeakSpot {
  topic: string;
  subject: string;
  source_ai: string;
  mastered: boolean;
  added_at: string;
}

interface FeedData {
  total_sessions: number;
  total_minutes: number;
  by_source: Record<string, { sessions: number; minutes: number }>;
  by_subject: Record<string, { sessions: number; minutes: number }>;
  open_weak_spots: WeakSpot[];
  mastered_count: number;
  recent_entries: StudyEntry[];
  updated_at?: string;
}

const TOKEN_STORAGE_KEY = 'savantix_private_mcp_token_v1';

function generatePrivateToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return 'sx_mcp_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const SOURCE_LABELS: Record<string, string> = {
  gemini: 'Gemini',
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  youtube: 'YouTube',
  google_ai_mode: 'Google AI Mode',
  other: 'Other',
};

export const CrossAIMCPHub: React.FC = () => {
  const { user, isGuest } = useAppContext();
  const accountId = !isGuest && (user?.email || user?.uid) ? String(user.email || user.uid).trim().toLowerCase() : '';

  const [token, setToken] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const existing = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (existing && existing.length >= 16) return existing;
    const fresh = generatePrivateToken();
    localStorage.setItem(TOKEN_STORAGE_KEY, fresh);
    return fresh;
  });

  const [cloudSynced, setCloudSynced] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importTokenVal, setImportTokenVal] = useState('');

  const [feed, setFeed] = useState<FeedData | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [webMcp, setWebMcp] = useState<WebMCPStatus>({ nativeSupported: false, registeredTools: [] });

  const [pasteSource, setPasteSource] = useState('chatgpt');
  const [pasteText, setPasteText] = useState('');
  const [extracting, setExtracting] = useState(false);

  const [quizTopic, setQuizTopic] = useState<string | null>(null);
  const [quizBody, setQuizBody] = useState('');
  const [quizLoading, setQuizLoading] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://savantix.pages.dev';
  const mcpUrl = `${origin}/api/mcp?token=${token}`;

  const saveTokenToCloud = useCallback(
    async (tok: string) => {
      if (!accountId || tok.length < 16) return;
      try {
        const res = await fetch('/api/mcp?action=account_token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account_id: accountId, token: tok }),
        });
        const d = await res.json();
        if (d.ok) setCloudSynced(true);
      } catch {}
    },
    [accountId]
  );

  // Auto-sync signed-in user's private MCP token across phone, tablet, and PC
  useEffect(() => {
    if (!accountId) {
      setCloudSynced(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/mcp?action=account_token&account_id=${encodeURIComponent(accountId)}`);
        const d = await res.json();
        if (cancelled || !d.ok) return;
        if (d.token && d.token.length >= 16) {
          if (d.token !== token) {
            localStorage.setItem(TOKEN_STORAGE_KEY, d.token);
            setToken(d.token);
          }
          setCloudSynced(true);
        } else if (token && token.length >= 16) {
          await saveTokenToCloud(token);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId, saveTokenToCloud]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const fetchFeed = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/mcp?action=feed&token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (data.ok) setFeed(data);
    } catch (err: any) {
      setStatusMsg('Unable to fetch feed: ' + (err?.message || err));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    setWebMcp(registerSavantixWebMCP());
    fetchFeed();
  }, [fetchFeed]);

  const handleRotateToken = async () => {
    if (!confirm('Generate a new private MCP token? Your old token URL will stop accessing this new isolated bucket.')) return;
    const fresh = generatePrivateToken();
    localStorage.setItem(TOKEN_STORAGE_KEY, fresh);
    setToken(fresh);
    await saveTokenToCloud(fresh);
    setStatusMsg('New private MCP token generated' + (accountId ? ' and synced to your Savantix account.' : '.'));
  };

  const handleImportToken = async () => {
    const cleaned = importTokenVal.trim().replace(/^.*token=/i, '').split('&')[0].trim();
    if (cleaned.length < 16) {
      setStatusMsg('Paste a valid private Savantix MCP token (at least 16 characters) or full MCP URL.');
      return;
    }
    localStorage.setItem(TOKEN_STORAGE_KEY, cleaned);
    setToken(cleaned);
    setImportTokenVal('');
    setImportOpen(false);
    await saveTokenToCloud(cleaned);
    setStatusMsg('Imported existing private MCP token' + (accountId ? ' and synced across your devices.' : '.'));
  };

  const handleTestLog = async () => {
    setStatusMsg('Sending live JSON-RPC 2.0 MCP tool call...');
    try {
      const res = await fetch(`/api/mcp?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: 'savantix_log_study_session',
            arguments: {
              source_ai: 'gemini',
              subject: 'Physics',
              topic: 'Rotational Dynamics & Moment of Inertia',
              duration_min: 35,
              summary: 'Verified live Savantix Cross-AI Study MCP round-trip with rolling-without-slipping derivation.',
              weak_spots: ['Parallel Axis Theorem edge cases'],
              confidence: 4,
            },
          },
        }),
      });
      const data = await res.json();
      if (data.result) {
        setStatusMsg('Live MCP round-trip verified! Session logged to your private Cloudflare Edge KV.');
        await fetchFeed();
      } else {
        setStatusMsg('MCP error: ' + (data.error?.message || 'unknown'));
      }
    } catch (err: any) {
      setStatusMsg('Error: ' + (err?.message || err));
    }
  };

  const handleExtractAndLog = async () => {
    if (!pasteText.trim()) return;
    setExtracting(true);
    setStatusMsg('Extracting structured study telemetry with Cloudflare Workers AI...');
    try {
      const aiRes = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            {
              role: 'system',
              content:
                'Extract a study log JSON object from the user\'s pasted chat or YouTube lecture notes. Return ONLY valid JSON with keys: subject (string), topic (string), duration_min (number), summary (string, max 2 sentences), weak_spots (array of 0-3 short strings), confidence (number 1-5). No markdown fences.',
            },
            { role: 'user', content: pasteText.slice(0, 4000) },
          ],
        }),
      });
      const aiData = await aiRes.json();
      const raw = String(aiData.reply || aiData.text || aiData.response || '').trim();
      const match = raw.match(/\{[\s\S]*\}/);
      if (!match) throw new Error('AI did not return valid JSON.');
      const parsed = JSON.parse(match[0]);

      const logRes = await fetch(`/api/mcp?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: 'savantix_log_study_session',
            arguments: {
              source_ai: pasteSource,
              subject: parsed.subject || 'General',
              topic: parsed.topic || 'Study Session',
              duration_min: Number(parsed.duration_min) || 25,
              summary: parsed.summary || pasteText.slice(0, 180),
              weak_spots: Array.isArray(parsed.weak_spots) ? parsed.weak_spots : [],
              confidence: Number(parsed.confidence) || 3,
            },
          },
        }),
      });
      const logData = await logRes.json();
      if (!logData.result) throw new Error(logData.error?.message || 'MCP log failed');

      setPasteText('');
      setStatusMsg(`Logged "${parsed.subject}: ${parsed.topic}" from ${SOURCE_LABELS[pasteSource] || pasteSource} to your private Savantix KV.`);
      await fetchFeed();
    } catch (err: any) {
      setStatusMsg('Extractor error: ' + (err?.message || err));
    } finally {
      setExtracting(false);
    }
  };

  const handleQuizWeakSpot = async (w: WeakSpot) => {
    setQuizTopic(`${w.subject}: ${w.topic}`);
    setQuizBody('Generating 3 sharp active-recall diagnostic questions via Cloudflare Workers AI...');
    setQuizLoading(true);
    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            {
              role: 'system',
              content:
                'You are a rigorous Olympiad/JEE STEM tutor. Generate exactly 3 concise, high-signal active-recall diagnostic questions targeting the student\'s weak spot, followed by a brief Answer Key at the bottom. Zero fluff.',
            },
            { role: 'user', content: `Subject: ${w.subject}. Weak concept to fix: ${w.topic}` },
          ],
        }),
      });
      const d = await res.json();
      setQuizBody(String(d.reply || d.text || d.response || 'No quiz generated.'));
    } catch (err: any) {
      setQuizBody('Quiz error: ' + (err?.message || err));
    } finally {
      setQuizLoading(false);
    }
  };

  const handleMarkMastered = async (topic: string) => {
    try {
      await fetch(`/api/mcp?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: { name: 'savantix_mark_mastered', arguments: { topic } },
        }),
      });
      if (quizTopic && quizTopic.toLowerCase().includes(topic.toLowerCase())) {
        setQuizTopic(null);
      }
      await fetchFeed();
    } catch {}
  };

  const geminiSchedulePrompt = `Every night at 10:00 PM, review the study topics, STEM derivations, coding questions, and weak concepts I explored across my Gemini chats today. Summarize them concisely and call savantix_log_study_session on my Savantix Cross-AI Study MCP (source_ai: "gemini") with the subject, topic, estimated duration_min, summary, and any weak_spots.`;

  const claudeMcpConfig = JSON.stringify(
    {
      mcpServers: {
        'savantix-study': {
          type: 'http',
          url: `${origin}/api/mcp`,
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--sx-border)] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-blue-400 mb-1.5">
            <Network className="w-3.5 h-3.5" /> Dedicated Cloudflare Remote MCP + W3C WebMCP · Privacy-First
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--sx-ink)]">Cross-AI Study Telemetry Hub</h1>
          <p className="text-sm text-[var(--sx-ink-muted)] mt-1 max-w-2xl">
            Connect <strong>Gemini</strong> (plus Scheduled Actions), <strong>ChatGPT</strong>, <strong>Claude</strong>, and <strong>YouTube</strong> into one private mastery engine — with automatic cross-device token sync, AI chat-digest extraction, and active-recall weak-spot quizzes.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-[11px] font-mono text-emerald-300">
            <Cloud className="w-3.5 h-3.5" /> {cloudSynced ? 'Account Synced' : accountId ? 'Syncing...' : 'Local Token'}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 text-[11px] font-mono text-blue-300">
            <Cpu className="w-3.5 h-3.5" /> WebMCP: {webMcp.nativeSupported ? 'Native Active' : `${webMcp.registeredTools.length} Tools`}
          </span>
          <button
            onClick={handleTestLog}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> Test Live MCP Call
          </button>
          <button
            onClick={fetchFeed}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-surface)] hover:bg-[var(--sx-surface-2)] text-xs font-medium text-[var(--sx-ink)] transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-lg border border-blue-500/30 bg-blue-500/10 text-xs text-blue-300 font-mono">
          {statusMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)]">
          <div className="text-[11px] font-mono uppercase text-[var(--sx-ink-muted)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-blue-400" /> Cross-AI Sessions
          </div>
          <div className="text-2xl font-bold text-[var(--sx-ink)] mt-1">{feed?.total_sessions ?? 0}</div>
        </div>
        <div className="p-4 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)]">
          <div className="text-[11px] font-mono uppercase text-[var(--sx-ink-muted)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-400" /> Tracked Study Time
          </div>
          <div className="text-2xl font-bold text-[var(--sx-ink)] mt-1">
            {((feed?.total_minutes ?? 0) / 60).toFixed(1)} <span className="text-xs font-normal text-[var(--sx-ink-muted)]">hrs</span>
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)]">
          <div className="text-[11px] font-mono uppercase text-[var(--sx-ink-muted)] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Open Weak Spots
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{feed?.open_weak_spots?.length ?? 0}</div>
        </div>
        <div className="p-4 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)]">
          <div className="text-[11px] font-mono uppercase text-[var(--sx-ink-muted)] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Mastered Concepts
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{feed?.mastered_count ?? 0}</div>
        </div>
      </div>

      {/* Instant Paste-Chat / YouTube Lecture Auto-Extractor */}
      <div className="p-5 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sx-ink)]">
            <FileText className="w-4 h-4 text-blue-400" /> Instant Chat / YouTube Lecture Logger (AI Auto-Extractor)
          </div>
          <select
            value={pasteSource}
            onChange={(e) => setPasteSource(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-bg)] text-xs text-[var(--sx-ink)]"
          >
            <option value="gemini">From Gemini</option>
            <option value="chatgpt">From ChatGPT</option>
            <option value="claude">From Claude</option>
            <option value="youtube">From YouTube Lecture</option>
            <option value="google_ai_mode">From Google AI Mode</option>
          </select>
        </div>
        <textarea
          rows={3}
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder="Paste any study chat excerpt, YouTube lecture notes, or problem you worked through — AI extracts the subject, topic, duration, summary, and weak spots straight into your private Savantix KV..."
          className="w-full p-3 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-bg)] text-xs text-[var(--sx-ink)] focus:outline-none focus:border-blue-500"
        />
        <div className="flex justify-end">
          <button
            onClick={handleExtractAndLog}
            disabled={extracting || !pasteText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> {extracting ? 'Extracting & Logging...' : 'AI Extract & Log to Savantix'}
          </button>
        </div>
      </div>

      {/* Active-Recall Weak-Spot Quizzer */}
      {quizTopic && (
        <div className="p-5 rounded-xl border border-blue-500/40 bg-[var(--sx-surface)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-300">
              <Brain className="w-4 h-4" /> Active-Recall Diagnostic: {quizTopic}
            </div>
            <button
              onClick={() => setQuizTopic(null)}
              className="text-xs text-[var(--sx-ink-muted)] hover:text-[var(--sx-ink)] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="p-3.5 rounded-lg bg-[var(--sx-bg)] border border-[var(--sx-border)] text-xs text-[var(--sx-ink)] whitespace-pre-wrap leading-relaxed">
            {quizLoading ? 'Generating diagnostic questions...' : quizBody}
          </div>
        </div>
      )}

      {/* Weak-Spot Radar & Unified Study Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)] space-y-3">
          <h2 className="text-sm font-semibold text-[var(--sx-ink)]">Unresolved Weak-Spot Radar</h2>
          {!feed?.open_weak_spots?.length ? (
            <p className="text-xs text-[var(--sx-ink-muted)]">No open weak spots logged yet across your connected AIs.</p>
          ) : (
            <div className="space-y-2">
              {feed.open_weak_spots.map((w, i) => (
                <div key={i} className="p-3 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-bg)] space-y-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--sx-ink)]">{w.topic}</div>
                    <div className="text-[11px] text-[var(--sx-ink-muted)] font-mono mt-0.5">
                      {w.subject} · via {SOURCE_LABELS[w.source_ai] || w.source_ai}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleQuizWeakSpot(w)}
                      className="px-2.5 py-1 rounded bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 text-[10.5px] font-semibold cursor-pointer"
                    >
                      Quiz Me
                    </button>
                    <button
                      onClick={() => handleMarkMastered(w.topic)}
                      className="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 text-[10.5px] font-semibold cursor-pointer"
                    >
                      Mastered
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 p-5 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)] space-y-3">
          <h2 className="text-sm font-semibold text-[var(--sx-ink)]">Unified Cross-AI Study Feed</h2>
          {!feed?.recent_entries?.length ? (
            <p className="text-xs text-[var(--sx-ink-muted)]">
              Connect Gemini, ChatGPT, or Claude with your private MCP URL below — or paste a study excerpt above.
            </p>
          ) : (
            <div className="space-y-2.5">
              {feed.recent_entries.map((e) => (
                <div key={e.id} className="p-3.5 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-bg)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10.5px] font-mono bg-blue-500/15 text-blue-300 border border-blue-500/25">
                        {SOURCE_LABELS[e.source_ai] || e.source_ai}
                      </span>
                      <span className="text-xs font-semibold text-[var(--sx-ink)]">
                        {e.subject}: {e.topic}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--sx-ink-muted)]">
                      {e.duration_min}m · {new Date(e.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {e.summary && <p className="text-xs text-[var(--sx-ink-muted)] mt-1.5 leading-relaxed">{e.summary}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Private MCP Endpoint & 1-Time Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sx-ink)]">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Your Private Savantix Remote MCP URL
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setImportOpen((v) => !v)}
                className="text-[11px] font-mono text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3 h-3" /> Paste Existing Token
              </button>
              <button
                onClick={handleRotateToken}
                className="text-[11px] font-mono text-[var(--sx-ink-muted)] hover:text-rose-400 cursor-pointer"
              >
                Rotate Token
              </button>
            </div>
          </div>

          {importOpen && (
            <div className="p-3 rounded-lg border border-blue-500/30 bg-[var(--sx-bg)] flex items-center gap-2">
              <input
                type="text"
                value={importTokenVal}
                onChange={(e) => setImportTokenVal(e.target.value)}
                placeholder="Paste sx_mcp_... token or full MCP URL from another device"
                className="flex-1 bg-transparent text-xs font-mono text-[var(--sx-ink)] focus:outline-none"
              />
              <button
                onClick={handleImportToken}
                className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
              >
                Apply
              </button>
            </div>
          )}

          <p className="text-xs text-[var(--sx-ink-muted)]">
            SHA-256 isolated in Cloudflare Edge KV{cloudSynced ? ' · automatically synced to your signed-in Savantix account across all devices' : ''}. Add once to <strong>Gemini Custom MCP</strong>, <strong>ChatGPT Connectors</strong>, or <strong>Claude Remote MCP</strong>.
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-[11px] font-mono px-3 py-2 rounded-lg bg-[var(--sx-bg)] border border-[var(--sx-border)] text-[var(--sx-ink)] overflow-x-auto whitespace-nowrap">
              {mcpUrl}
            </code>
            <button
              onClick={() => copyText('url', mcpUrl)}
              className="px-3 py-2 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-surface-2)] text-xs font-medium text-[var(--sx-ink)] inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedKey === 'url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'url' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="pt-2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-[var(--sx-ink)]">Claude / OpenCode / Generic MCP JSON</span>
              <button
                onClick={() => copyText('json', claudeMcpConfig)}
                className="text-[11px] text-blue-400 hover:underline cursor-pointer"
              >
                {copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}
              </button>
            </div>
            <pre className="text-[11px] font-mono p-3 rounded-lg bg-[var(--sx-bg)] border border-[var(--sx-border)] text-[var(--sx-ink-muted)] overflow-x-auto">
              {claudeMcpConfig}
            </pre>
          </div>
        </div>

        <div className="p-5 rounded-xl border border-[var(--sx-border)] bg-[var(--sx-surface)] space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sx-ink)]">
            <Sparkles className="w-4 h-4 text-blue-400" /> Gemini Scheduled Action (Automatic Nightly Sync)
          </div>
          <p className="text-xs text-[var(--sx-ink-muted)]">
            Paste into <strong>Gemini Scheduled Actions</strong> once your Savantix MCP is connected so Gemini logs your daily study digest automatically:
          </p>
          <div className="p-3 rounded-lg bg-[var(--sx-bg)] border border-[var(--sx-border)] text-xs text-[var(--sx-ink)] leading-relaxed">
            {geminiSchedulePrompt}
          </div>
          <button
            onClick={() => copyText('sched', geminiSchedulePrompt)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-surface-2)] text-xs font-medium text-[var(--sx-ink)] cursor-pointer"
          >
            {copiedKey === 'sched' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey === 'sched' ? 'Copied Schedule Prompt' : 'Copy Gemini Schedule Prompt'}
          </button>

          <div className="pt-3 border-t border-[var(--sx-border)]">
            <div className="text-xs font-semibold text-[var(--sx-ink)] mb-2">Study Split by AI Platform</div>
            <div className="flex flex-wrap gap-2">
              {Object.keys(feed?.by_source || {}).length === 0 ? (
                <span className="text-xs text-[var(--sx-ink-muted)]">No Cross-AI sessions logged yet — paste a chat above or click "Test Live MCP Call".</span>
              ) : (
                Object.entries(feed!.by_source).map(([src, stats]) => (
                  <div key={src} className="px-3 py-1.5 rounded-lg border border-[var(--sx-border)] bg-[var(--sx-bg)] text-xs">
                    <span className="font-semibold text-[var(--sx-ink)]">{SOURCE_LABELS[src] || src}</span>
                    <span className="text-[var(--sx-ink-muted)] ml-2 font-mono">
                      {stats.sessions}× · {stats.minutes}m
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
