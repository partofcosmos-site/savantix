import React, { useState, useEffect, useCallback } from 'react';
import {
  Network,
  Copy,
  Check,
  RefreshCw,
  Layers,
  BookOpen,
  CheckSquare,
  Activity,
  RotateCcw,
  Trash2,
  Download,
  ChevronLeft,
  ChevronRight,
  Eye,
  Palette,
  Sparkles,
  CheckCircle2,
  Circle,
  AlertTriangle,
  KeyRound,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { auth } from '../firebase';
import {
  broadcastMcpWorkspaceUpdate,
  MCP_TOKEN_KEY,
  type McpWorkspaceConfig,
} from '../utils/mcpAppearance';

interface Flashcard {
  id: string;
  front: string;
  back: string;
  hint?: string;
  formula?: string;
  recall_state: 'new' | 'solid' | 'shaky' | 'blank';
  interval_days: number;
  next_review_at: string;
  reviews: number;
}

interface FlashcardDeck {
  id: string;
  title: string;
  subject: string;
  exam_track: string;
  source_ai: string;
  cards: Flashcard[];
  created_at: string;
  updated_at: string;
}

interface StudyMaterial {
  id: string;
  title: string;
  subject: string;
  kind: 'formula_sheet' | 'derivation' | 'concept_note' | 'cheat_sheet' | 'problem_set';
  source_ai: string;
  content_markdown: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

interface WorkspaceTask {
  id: string;
  title: string;
  subject: string;
  due_date?: string;
  scheduled_slot?: string;
  duration_min: number;
  mode: string;
  completed: boolean;
  source_ai: string;
  created_at: string;
}

interface StudyEntry {
  id: string;
  source_ai: string;
  subject: string;
  topic: string;
  subtopics?: string[];
  exam_track?: string;
  activity_type?: string;
  duration_min: number;
  problems_attempted?: number;
  problems_solved?: number;
  summary: string;
  formulas_or_takeaways?: string[];
  mistakes_made?: string[];
  weak_spots?: string[];
  confidence: number;
  next_review_at?: string;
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
  total_problems_attempted: number;
  total_problems_solved: number;
  accuracy_pct: number | null;
  total_decks: number;
  total_flashcards: number;
  total_materials: number;
  open_tasks_count: number;
  due_reviews: Array<{ id: string; kind: string; subject: string; topic: string; next_review_at: string }>;
  open_weak_spots: WeakSpot[];
  mastered_count: number;
  decks: FlashcardDeck[];
  materials: StudyMaterial[];
  tasks: WorkspaceTask[];
  workspace: McpWorkspaceConfig;
  rollback_count: number;
  recent_entries: StudyEntry[];
  updated_at: string;
}

type HubTab = 'flashcards' | 'vault' | 'tasks' | 'setup';

function generatePrivateToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return 'svx_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const CrossAIMCPHub: React.FC = () => {
  const { user, isGuest } = useAppContext();
  const [activeSubTab, setActiveSubTab] = useState<HubTab>('flashcards');
  const [token, setToken] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(MCP_TOKEN_KEY);
      if (saved && saved.length >= 16) return saved;
      const fresh = generatePrivateToken();
      localStorage.setItem(MCP_TOKEN_KEY, fresh);
      return fresh;
    } catch {
      return generatePrivateToken();
    }
  });
  const [tokenInput, setTokenInput] = useState('');
  const [showTokenImport, setShowTokenImport] = useState(false);
  const [feed, setFeed] = useState<FeedData | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Flashcard study state
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [grading, setGrading] = useState(false);

  // Vault filter
  const [vaultQuery, setVaultQuery] = useState('');
  const [expandedMatId, setExpandedMatId] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://savantix.pages.dev';
  const mcpUrl = `${origin}/api/mcp?token=${token}`;

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3200);
  };

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {}
  };

  // Sync account-bound private token across devices (verified via Firebase ID token)
  useEffect(() => {
    if (isGuest || !user?.uid) return;
    (async () => {
      try {
        const idToken = await auth.currentUser?.getIdToken?.();
        if (!idToken) return;
        const headers = { Authorization: `Bearer ${idToken}` };
        const res = await fetch('/api/mcp?action=account_token', { headers });
        const data = await res.json();
        if (data?.ok && data.token && data.token.length >= 16) {
          if (data.token !== token) {
            localStorage.setItem(MCP_TOKEN_KEY, data.token);
            setToken(data.token);
          }
        } else if (res.ok) {
          await fetch('/api/mcp?action=account_token', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ token }),
          });
        }
      } catch {}
    })();
  }, [user?.uid, user?.email, isGuest]);

  const loadFeed = useCallback(async (silent = false) => {
    if (!token || token.length < 16) return;
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/mcp?action=feed&token=${encodeURIComponent(token)}`);
      const data = await res.json();
      if (data?.ok) {
        setFeed(data as FeedData);
        broadcastMcpWorkspaceUpdate(data.workspace || null, Number(data.rollback_count) || 0);
      }
    } catch {
    } finally {
      if (!silent) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadFeed();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadFeed(true);
    }, 12000);
    const onForceRefresh = () => loadFeed(true);
    window.addEventListener('savantix:mcp-force-refresh', onForceRefresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('savantix:mcp-force-refresh', onForceRefresh);
    };
  }, [loadFeed]);

  const callMcpTool = async (name: string, args: Record<string, unknown>) => {
    const res = await fetch(`/api/mcp?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name, arguments: args } }),
    });
    return res.json();
  };

  const handleGradeCard = async (deckId: string, cardId: string, state: 'solid' | 'shaky' | 'blank') => {
    setGrading(true);
    try {
      await callMcpTool('savantix_grade_flashcard', { deck_id: deckId, card_id: cardId, recall_state: state });
      await loadFeed(true);
      setFlipped(false);
      setShowHint(false);
      const deck = feed?.decks.find((d) => d.id === deckId);
      if (deck && cardIdx + 1 < deck.cards.length) setCardIdx((i) => i + 1);
      flashStatus(`Marked ${state.toUpperCase()} — spaced interval updated`);
    } finally {
      setGrading(false);
    }
  };

  const handleExportAnkiCsv = (deck: FlashcardDeck) => {
    const esc = (s: string) => `"${String(s || '').replace(/"/g, '""')}"`;
    const rows = deck.cards.map((c) => {
      const backFull = [c.back, c.formula ? `Formula: ${c.formula}` : '', c.hint ? `Hint: ${c.hint}` : '']
        .filter(Boolean)
        .join('\n');
      return `${esc(c.front)},${esc(backFull)},${esc(deck.subject)}`;
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deck.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_anki.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Exported Anki CSV');
  };

  const handleDeleteItem = async (kind: 'deck' | 'material' | 'task' | 'entry', id: string) => {
    await fetch(`/api/mcp?kind=${kind}&id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`, {
      method: 'DELETE',
    });
    if (kind === 'deck' && selectedDeckId === id) {
      setSelectedDeckId(null);
      setCardIdx(0);
    }
    await loadFeed(true);
    flashStatus('Removed from workspace');
  };

  const handleToggleTask = async (task: WorkspaceTask) => {
    await callMcpTool('savantix_manage_tasks', {
      action: task.completed ? 'uncomplete' : 'complete',
      task_id: task.id,
    });
    await loadFeed(true);
  };

  const handleMasterWeakSpot = async (topic: string) => {
    await callMcpTool('savantix_mark_mastered', { topic });
    await loadFeed(true);
    flashStatus(`Marked "${topic}" mastered`);
  };

  const handleRollbackWorkspace = async () => {
    await callMcpTool('savantix_manage_workspace', { action: 'rollback' });
    await loadFeed(true);
    flashStatus('Reverted to previous workspace revision');
  };

  const handleResetUi = async () => {
    await callMcpTool('savantix_customize_ui', { action: 'reset', note: 'Manual reset from Savantix UI' });
    await loadFeed(true);
    flashStatus('Restored default Savantix appearance');
  };

  const syncTokenToAccount = async (nextTok: string) => {
    if (isGuest || !user?.uid) return;
    try {
      const idToken = await auth.currentUser?.getIdToken?.();
      if (!idToken) return;
      await fetch('/api/mcp?action=account_token', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: nextTok }),
      });
    } catch {}
  };

  const handleRotateToken = async () => {
    const fresh = generatePrivateToken();
    localStorage.setItem(MCP_TOKEN_KEY, fresh);
    setToken(fresh);
    await syncTokenToAccount(fresh);
    flashStatus('Rotated private MCP token ? update your MCP URL in Gemini/ChatGPT/Claude');
  };

  const handleImportToken = async () => {
    const clean = tokenInput.trim();
    if (clean.length < 16) return flashStatus('Token must be at least 16 characters');
    localStorage.setItem(MCP_TOKEN_KEY, clean);
    setToken(clean);
    await syncTokenToAccount(clean);
    setShowTokenImport(false);
    setTokenInput('');
    flashStatus('Private MCP token updated & synced');
  };

  const activeDeck = feed?.decks.find((d) => d.id === selectedDeckId) || feed?.decks[0] || null;
  const safeCardIdx = activeDeck ? Math.min(cardIdx, Math.max(0, activeDeck.cards.length - 1)) : 0;
  const activeCard = activeDeck?.cards[safeCardIdx] || null;

  const filteredMaterials = (feed?.materials || []).filter((m) => {
    if (!vaultQuery.trim()) return true;
    const q = vaultQuery.toLowerCase();
    return (
      m.title.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.content_markdown.toLowerCase().includes(q) ||
      (m.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  });

  const appearance = feed?.workspace?.appearance;
  const navOverrideCount = Object.keys(appearance?.nav_overrides || {}).length;

  const subTabs: Array<{ id: HubTab; label: string; icon: React.ComponentType<any>; count?: number }> = [
    { id: 'flashcards', label: 'Flashcards', icon: Layers, count: feed?.total_flashcards || 0 },
    { id: 'vault', label: 'Study Vault', icon: BookOpen, count: feed?.total_materials || 0 },
    { id: 'tasks', label: 'Tasks & Blocks', icon: CheckSquare, count: feed?.open_tasks_count || 0 },
    { id: 'setup', label: 'Telemetry & MCP', icon: Activity, count: feed?.total_sessions || 0 },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--sx-hairline)]">
        <div>
          <div className="flex items-center gap-2">
            <Network className="w-5 h-5" style={{ color: 'var(--sx-accent)' }} />
            <h1 className="text-xl font-semibold tracking-tight text-[var(--sx-ink)]">
              Cross-AI MCP Studio
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-[var(--sx-signal-bg)] text-[var(--sx-signal-text)] border border-[var(--sx-signal-border)]">
              v3.1 · 11 Live Tools
            </span>
          </div>
          <p className="text-xs text-[var(--sx-ink-secondary)] mt-1">
            Anything Gemini, ChatGPT, or Claude creates — flashcards, formula sheets, tasks, or custom themes & icons — syncs live here automatically.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(feed?.rollback_count || 0) > 0 && (
            <button
              type="button"
              onClick={handleRollbackWorkspace}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium border border-[var(--sx-hairline)] bg-[var(--sx-surface)] text-[var(--sx-ink-secondary)] hover:text-[var(--sx-ink)] hover:bg-[var(--sx-hover)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo ({feed?.rollback_count})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadFeed(false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-xs font-medium border border-[var(--sx-hairline)] bg-[var(--sx-surface)] text-[var(--sx-ink)] hover:bg-[var(--sx-hover)] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-3 py-2 rounded-[7px] text-xs bg-[var(--sx-safe-bg)] border border-[var(--sx-safe-border)] text-[var(--sx-safe)] font-medium">
          {statusMsg}
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="flex items-center gap-1 border-b border-[var(--sx-hairline)] overflow-x-auto">
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-[var(--sx-accent)] text-[var(--sx-ink)]'
                  : 'border-transparent text-[var(--sx-ink-secondary)] hover:text-[var(--sx-ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              <span className="px-1.5 py-0.5 rounded bg-[var(--sx-elevated)] text-[10px] font-mono text-[var(--sx-ink-secondary)]">
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FLASHCARDS */}
      {activeSubTab === 'flashcards' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Deck List */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-[var(--sx-ink-secondary)] px-1">
              Decks ({feed?.decks.length || 0})
            </div>
            {(!feed || feed.decks.length === 0) ? (
              <div className="p-4 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] text-xs text-[var(--sx-ink-secondary)] space-y-2">
                <p className="font-medium text-[var(--sx-ink)]">No flashcard decks yet.</p>
                <p>Ask Gemini: "Create a 10-card Rotational Dynamics flashcard deck in Savantix with formulas and hints."</p>
              </div>
            ) : (
              feed.decks.map((deck) => {
                const selected = activeDeck?.id === deck.id;
                const solidCount = deck.cards.filter((c) => c.recall_state === 'solid').length;
                return (
                  <div
                    key={deck.id}
                    onClick={() => {
                      setSelectedDeckId(deck.id);
                      setCardIdx(0);
                      setFlipped(false);
                      setShowHint(false);
                    }}
                    className={`p-3 rounded-[8px] border cursor-pointer transition-colors ${
                      selected
                        ? 'border-[var(--sx-accent)] bg-[var(--sx-signal-bg)]'
                        : 'border-[var(--sx-hairline)] bg-[var(--sx-surface)] hover:bg-[var(--sx-hover)]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--sx-ink)] truncate">{deck.title}</div>
                        <div className="text-[11px] text-[var(--sx-ink-secondary)] mt-0.5">
                          {deck.subject} · {deck.cards.length} cards · {solidCount} solid
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExportAnkiCsv(deck);
                          }}
                          title="Export Anki CSV"
                          className="p-1 text-[var(--sx-ink-muted)] hover:text-[var(--sx-ink)] rounded cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteItem('deck', deck.id);
                          }}
                          title="Delete deck"
                          className="p-1 text-[var(--sx-ink-muted)] hover:text-[var(--sx-fault)] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Active Card Stage */}
          <div className="lg:col-span-2">
            {activeDeck && activeCard ? (
              <div className="p-5 rounded-[10px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] space-y-4">
                <div className="flex items-center justify-between text-xs text-[var(--sx-ink-secondary)]">
                  <span>
                    {activeDeck.title} · Card {safeCardIdx + 1} of {activeDeck.cards.length}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[var(--sx-elevated)] font-mono text-[11px] uppercase">
                    {activeCard.recall_state} · {activeCard.interval_days}d
                  </span>
                </div>

                <div
                  onClick={() => setFlipped((f) => !f)}
                  className="min-h-[210px] p-6 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-elevated)]/60 flex flex-col justify-center cursor-pointer select-none"
                >
                  <div className="text-[11px] uppercase tracking-wider text-[var(--sx-ink-muted)] mb-2">
                    {flipped ? 'Answer' : 'Active Recall Prompt'}
                  </div>
                  <div className="text-base font-medium text-[var(--sx-ink)] whitespace-pre-wrap leading-relaxed">
                    {flipped ? activeCard.back : activeCard.front}
                  </div>
                  {flipped && activeCard.formula && (
                    <div className="mt-4 px-3 py-2 rounded bg-[var(--sx-surface)] border border-[var(--sx-hairline)] font-mono text-xs text-[var(--sx-ink)]">
                      {activeCard.formula}
                    </div>
                  )}
                  {!flipped && activeCard.hint && showHint && (
                    <div className="mt-3 text-xs text-[var(--sx-ink-secondary)] italic">
                      Hint: {activeCard.hint}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCardIdx((i) => Math.max(0, i - 1));
                        setFlipped(false);
                        setShowHint(false);
                      }}
                      disabled={safeCardIdx === 0}
                      className="p-1.5 rounded border border-[var(--sx-hairline)] text-[var(--sx-ink)] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCardIdx((i) => Math.min(activeDeck.cards.length - 1, i + 1));
                        setFlipped(false);
                        setShowHint(false);
                      }}
                      disabled={safeCardIdx >= activeDeck.cards.length - 1}
                      className="p-1.5 rounded border border-[var(--sx-hairline)] text-[var(--sx-ink)] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {activeCard.hint && !flipped && (
                      <button
                        type="button"
                        onClick={() => setShowHint((h) => !h)}
                        className="px-2.5 py-1.5 rounded text-xs border border-[var(--sx-hairline)] text-[var(--sx-ink-secondary)] hover:text-[var(--sx-ink)] cursor-pointer"
                      >
                        {showHint ? 'Hide Hint' : 'Hint'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-[var(--sx-hairline)] bg-[var(--sx-elevated)] text-[var(--sx-ink)] cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{flipped ? 'Show Question' : 'Reveal Answer'}</span>
                    </button>
                  </div>

                  {/* Dunlosky 3-state retrieval grading */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={grading}
                      onClick={() => handleGradeCard(activeDeck.id, activeCard.id, 'blank')}
                      className="px-3 py-1.5 rounded text-xs font-medium bg-[var(--sx-fault-bg)] border border-[var(--sx-fault-border)] text-[var(--sx-fault)] cursor-pointer"
                    >
                      Blank (1d)
                    </button>
                    <button
                      type="button"
                      disabled={grading}
                      onClick={() => handleGradeCard(activeDeck.id, activeCard.id, 'shaky')}
                      className="px-3 py-1.5 rounded text-xs font-medium bg-[var(--sx-caution-bg)] border border-[var(--sx-caution-border)] text-[var(--sx-caution)] cursor-pointer"
                    >
                      Shaky
                    </button>
                    <button
                      type="button"
                      disabled={grading}
                      onClick={() => handleGradeCard(activeDeck.id, activeCard.id, 'solid')}
                      className="px-3 py-1.5 rounded text-xs font-medium bg-[var(--sx-safe-bg)] border border-[var(--sx-safe-border)] text-[var(--sx-safe)] cursor-pointer"
                    >
                      Solid
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 rounded-[10px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] text-center text-xs text-[var(--sx-ink-secondary)]">
                Select or generate a flashcard deck from Gemini, ChatGPT, or Claude to start closed-book retrieval practice.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STUDY VAULT */}
      {activeSubTab === 'vault' && (
        <div className="space-y-3">
          <input
            type="text"
            value={vaultQuery}
            onChange={(e) => setVaultQuery(e.target.value)}
            placeholder="Filter formula sheets, derivations, notes, or tags..."
            className="w-full px-3 py-2 rounded-[8px] text-xs bg-[var(--sx-surface)] border border-[var(--sx-hairline)] text-[var(--sx-ink)] focus:outline-none focus:border-[var(--sx-accent)]"
          />
          {filteredMaterials.length === 0 ? (
            <div className="p-6 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] text-xs text-[var(--sx-ink-secondary)]">
              No study materials yet. Ask Gemini: "Save a Rotational Inertia formula sheet to my Savantix Study Vault."
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredMaterials.map((mat) => {
                const open = expandedMatId === mat.id || filteredMaterials.length === 1;
                return (
                  <div key={mat.id} className="rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] overflow-hidden">
                    <div
                      onClick={() => setExpandedMatId(open ? null : mat.id)}
                      className="px-4 py-3 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--sx-hover)]/30"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-[var(--sx-ink)]">{mat.title}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--sx-elevated)] text-[10px] uppercase text-[var(--sx-ink-secondary)]">
                            {mat.kind.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-[var(--sx-ink-muted)]">{mat.subject}</span>
                        </div>
                        {mat.tags?.length > 0 && (
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            {mat.tags.map((tg) => (
                              <span key={tg} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--sx-canvas)] border border-[var(--sx-hairline)] text-[var(--sx-ink-muted)]">
                                #{tg}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyText(mat.content_markdown, mat.id);
                          }}
                          className="p-1.5 text-[var(--sx-ink-muted)] hover:text-[var(--sx-ink)] rounded cursor-pointer"
                          title="Copy Markdown"
                        >
                          {copiedId === mat.id ? <Check className="w-3.5 h-3.5 text-[var(--sx-safe)]" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteItem('material', mat.id);
                          }}
                          className="p-1.5 text-[var(--sx-ink-muted)] hover:text-[var(--sx-fault)] rounded cursor-pointer"
                          title="Delete material"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {open && (
                      <pre className="px-4 py-3 border-t border-[var(--sx-hairline)] bg-[var(--sx-canvas)] text-xs text-[var(--sx-ink)] whitespace-pre-wrap leading-relaxed overflow-x-auto">
                        {mat.content_markdown}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TASKS & STUDY BLOCKS */}
      {activeSubTab === 'tasks' && (
        <div className="space-y-2.5">
          {(!feed || feed.tasks.length === 0) ? (
            <div className="p-6 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] text-xs text-[var(--sx-ink-secondary)]">
              No LLM-scheduled study blocks yet. Ask Gemini: "Schedule a 45-minute Physics retrieval block in Savantix for tomorrow at 17:00."
            </div>
          ) : (
            feed.tasks.map((t) => (
              <div
                key={t.id}
                className="px-4 py-3 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => handleToggleTask(t)}
                  className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                >
                  {t.completed ? (
                    <CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--sx-safe)] shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 mt-0.5 text-[var(--sx-ink-muted)] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${t.completed ? 'line-through text-[var(--sx-ink-muted)]' : 'text-[var(--sx-ink)]'}`}>
                      {t.title}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-[var(--sx-ink-secondary)] mt-0.5">
                      <span>{t.subject}</span>
                      <span>· {t.duration_min} min</span>
                      <span className="px-1.5 py-0.5 rounded bg-[var(--sx-elevated)] uppercase text-[10px]">{t.mode}</span>
                      {t.scheduled_slot && <span>· {t.scheduled_slot}</span>}
                      {t.due_date && <span>· Due {t.due_date}</span>}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteItem('task', t.id)}
                  className="p-1.5 text-[var(--sx-ink-muted)] hover:text-[var(--sx-fault)] rounded cursor-pointer shrink-0"
                  title="Delete task"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: TELEMETRY, LIVE UI CUSTOMIZATION & MCP SETUP */}
      {activeSubTab === 'setup' && (
        <div className="space-y-4">
          {/* Private MCP Endpoint Card */}
          <div className="p-4 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4" style={{ color: 'var(--sx-accent)' }} />
                <h2 className="text-sm font-semibold text-[var(--sx-ink)]">Your Private Savantix MCP URL</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTokenImport((s) => !s)}
                className="text-xs text-[var(--sx-ink-secondary)] hover:text-[var(--sx-ink)] underline cursor-pointer"
              >
                {showTokenImport ? 'Cancel' : 'Use existing token'}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded bg-[var(--sx-canvas)] border border-[var(--sx-hairline)] text-xs text-[var(--sx-ink)] overflow-x-auto">
                {mcpUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText(mcpUrl, 'mcp_url')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[7px] text-xs font-medium bg-[var(--sx-btn-primary-bg)] text-[var(--sx-btn-primary-ink)] cursor-pointer shrink-0"
              >
                {copiedId === 'mcp_url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === 'mcp_url' ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
            {showTokenImport && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste private svx_... token"
                  className="flex-1 px-3 py-1.5 rounded text-xs bg-[var(--sx-canvas)] border border-[var(--sx-hairline)] text-[var(--sx-ink)]"
                />
                <button
                  type="button"
                  onClick={handleImportToken}
                  className="px-3 py-1.5 rounded text-xs font-medium bg-[var(--sx-elevated)] border border-[var(--sx-hairline)] text-[var(--sx-ink)] cursor-pointer"
                >
                  Save Token
                </button>
              </div>
            )}
            <p className="text-[11px] text-[var(--sx-ink-secondary)]">
              Paste this exact URL into Gemini, ChatGPT, or Claude MCP settings. All 16 full-site tools (including live theme/icon customization, flashcards, study vault, tasks, and telemetry) work automatically with zero API keys.
            </p>
          </div>

          {/* Live Website Appearance Controlled by MCP */}
          <div className="p-4 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4" style={{ color: 'var(--sx-accent)' }} />
                <h2 className="text-sm font-semibold text-[var(--sx-ink)]">Live Website Appearance (MCP-Controlled)</h2>
                <span className="text-[11px] font-mono text-[var(--sx-ink-muted)]">Rev {feed?.workspace?.rev || 1}</span>
              </div>
              <div className="flex items-center gap-2">
                {(feed?.rollback_count || 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleRollbackWorkspace}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs border border-[var(--sx-hairline)] text-[var(--sx-ink)] hover:bg-[var(--sx-hover)] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo Last</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetUi}
                  className="px-2.5 py-1 rounded text-xs border border-[var(--sx-hairline)] text-[var(--sx-ink-secondary)] hover:text-[var(--sx-ink)] hover:bg-[var(--sx-hover)] cursor-pointer"
                >
                  Reset Default
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded bg-[var(--sx-canvas)] border border-[var(--sx-hairline)]">
                <div className="text-[10px] text-[var(--sx-ink-muted)]">Brand & Icon</div>
                <div className="font-medium text-[var(--sx-ink)] truncate mt-0.5">
                  {appearance?.brand_name || 'Savantix'} {appearance?.brand_icon ? `(${appearance.brand_icon})` : ''}
                </div>
              </div>
              <div className="p-2.5 rounded bg-[var(--sx-canvas)] border border-[var(--sx-hairline)]">
                <div className="text-[10px] text-[var(--sx-ink-muted)]">Surface Preset</div>
                <div className="font-medium text-[var(--sx-ink)] capitalize mt-0.5">
                  {appearance?.surface_preset || 'default'} ({appearance?.theme_mode || 'auto'})
                </div>
              </div>
              <div className="p-2.5 rounded bg-[var(--sx-canvas)] border border-[var(--sx-hairline)]">
                <div className="text-[10px] text-[var(--sx-ink-muted)]">Accent & Font</div>
                <div className="font-medium text-[var(--sx-ink)] flex items-center gap-1.5 mt-0.5">
                  <span
                    className="w-3 h-3 rounded-full border border-[var(--sx-border)] shrink-0"
                    style={{ backgroundColor: appearance?.accent_color || 'var(--sx-accent)' }}
                  />
                  <span>{appearance?.accent_color || 'default'} · {appearance?.font_family || 'sans'}</span>
                </div>
              </div>
              <div className="p-2.5 rounded bg-[var(--sx-canvas)] border border-[var(--sx-hairline)]">
                <div className="text-[10px] text-[var(--sx-ink-muted)]">Nav Overrides</div>
                <div className="font-medium text-[var(--sx-ink)] mt-0.5">
                  {navOverrideCount} tab{navOverrideCount === 1 ? '' : 's'} customized
                </div>
              </div>
            </div>
            <div className="text-[11px] text-[var(--sx-ink-secondary)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sx-accent)' }} />
              <span>
                Try telling Gemini: <em>"Style my Savantix as a warm paper studio with #ea580c accent, brand name 'Physics Lab', atom icon, and rename Cross-AI MCP to 'AI Brain' with brain icon."</em>
              </span>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)]">
              <div className="text-[11px] text-[var(--sx-ink-muted)]">Sessions</div>
              <div className="text-lg font-semibold font-mono text-[var(--sx-ink)]">{feed?.total_sessions || 0}</div>
            </div>
            <div className="p-3 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)]">
              <div className="text-[11px] text-[var(--sx-ink-muted)]">Logged Time</div>
              <div className="text-lg font-semibold font-mono text-[var(--sx-ink)]">{feed?.total_minutes || 0}m</div>
            </div>
            <div className="p-3 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)]">
              <div className="text-[11px] text-[var(--sx-ink-muted)]">Problem Accuracy</div>
              <div className="text-lg font-semibold font-mono text-[var(--sx-ink)]">
                {feed?.accuracy_pct != null ? `${feed.accuracy_pct}%` : '—'}
              </div>
            </div>
            <div className="p-3 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)]">
              <div className="text-[11px] text-[var(--sx-ink-muted)]">Due Reviews</div>
              <div className="text-lg font-semibold font-mono text-[var(--sx-ink)]">{feed?.due_reviews.length || 0}</div>
            </div>
          </div>

          {/* Weak Spots */}
          {(feed?.open_weak_spots.length || 0) > 0 && (
            <div className="p-4 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--sx-ink)]">
                <AlertTriangle className="w-3.5 h-3.5 text-[var(--sx-caution)]" />
                <span>Open Weak Spots ({feed?.open_weak_spots.length})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {feed!.open_weak_spots.map((w) => (
                  <div
                    key={`${w.subject}-${w.topic}`}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[6px] bg-[var(--sx-canvas)] border border-[var(--sx-hairline)] text-xs"
                  >
                    <span className="text-[var(--sx-ink)]">{w.topic}</span>
                    <span className="text-[10px] text-[var(--sx-ink-muted)]">{w.subject}</span>
                    <button
                      type="button"
                      onClick={() => handleMasterWeakSpot(w.topic)}
                      className="text-[10px] font-medium text-[var(--sx-safe)] hover:underline cursor-pointer"
                    >
                      Master
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent High-Precision Sessions */}
          {(feed?.recent_entries.length || 0) > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--sx-ink-secondary)]">Recent Cross-AI Sessions</div>
              {feed!.recent_entries.map((e) => (
                <div key={e.id} className="p-3.5 rounded-[8px] border border-[var(--sx-hairline)] bg-[var(--sx-surface)] space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-[var(--sx-ink)]">{e.topic}</div>
                      <div className="text-[11px] text-[var(--sx-ink-secondary)]">
                        {e.subject} · {e.source_ai} · {e.duration_min}m · Confidence {e.confidence}/5
                        {e.problems_attempted ? ` · ${e.problems_solved || 0}/${e.problems_attempted} solved` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem('entry', e.id)}
                      className="p-1 text-[var(--sx-ink-muted)] hover:text-[var(--sx-fault)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--sx-ink-secondary)]">{e.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
