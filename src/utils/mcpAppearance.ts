import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Atom,
  Award,
  BarChart2,
  BookOpen,
  Brain,
  CalendarDays,
  Clock,
  Code2,
  Compass,
  Cpu,
  Flame,
  FlaskConical,
  Globe,
  GraduationCap,
  Layers,
  LayoutDashboard,
  MessageSquareHeart,
  Network,
  PenTool,
  Rocket,
  Settings,
  Shield,
  Sparkles,
  Star,
  Target,
  Terminal,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { applyTheme, toggleTheme } from './themeManager';
import { useAppContext } from '../context/AppContext';
import { loadInstitutionalState, saveInstitutionalState } from '../services/attendanceRegulatorService';
import { CloudSyncService } from '../services/cloudSyncService';
import { auth } from '../firebase';

export interface NavOverride {
  label?: string;
  icon?: string;
  hidden?: boolean;
}

export interface CustomSidebarLink {
  label: string;
  href: string;
  icon?: string;
}

export interface WorkspaceAppearance {
  brand_name?: string;
  brand_icon?: string;
  theme_mode?: 'dark' | 'light';
  surface_preset?: 'default' | 'paper' | 'obsidian' | 'slate' | 'sage' | 'sepia' | 'nord';
  accent_color?: string;
  font_family?: 'sans' | 'serif' | 'mono';
  density?: 'compact' | 'comfortable' | 'spacious';
  border_radius?: 'sharp' | 'subtle' | 'rounded';
  nav_overrides?: Record<string, NavOverride>;
  custom_links?: CustomSidebarLink[];
}

export interface McpWorkspaceConfig {
  exam_target?: string;
  exam_date?: string;
  school_days_per_week?: 5 | 6;
  focus_banner?: string;
  goals: string[];
  appearance?: WorkspaceAppearance;
  rev: number;
}

export const WORKSPACE_CACHE_KEY = 'savantix_mcp_workspace_cache_v1';
export const MCP_TOKEN_KEY = 'savantix_mcp_token_v1';
const INGESTED_IDS_KEY = 'savantix_mcp_ingested_ids_v1';
const EXECUTED_CMDS_KEY = 'savantix_mcp_executed_cmds_v1';

export const ICON_REGISTRY: Record<string, LucideIcon> = {
  atom: Atom,
  award: Award,
  chart: BarChart2,
  book: BookOpen,
  brain: Brain,
  calendar: CalendarDays,
  clock: Clock,
  code: Code2,
  compass: Compass,
  cpu: Cpu,
  flame: Flame,
  flask: FlaskConical,
  globe: Globe,
  'graduation-cap': GraduationCap,
  layers: Layers,
  dashboard: LayoutDashboard,
  heart: MessageSquareHeart,
  network: Network,
  pen: PenTool,
  rocket: Rocket,
  settings: Settings,
  shield: Shield,
  sparkles: Sparkles,
  star: Star,
  target: Target,
  terminal: Terminal,
  zap: Zap,
};

export function resolveWorkspaceIcon(slug: string | undefined, fallback: LucideIcon): LucideIcon {
  if (!slug) return fallback;
  return ICON_REGISTRY[slug.trim().toLowerCase()] || fallback;
}

interface PresetVars {
  mode: 'dark' | 'light';
  vars: Record<string, string>;
}

export const SURFACE_PRESETS: Record<string, PresetVars> = {
  paper: {
    mode: 'light',
    vars: {
      '--sx-canvas': '#f4f3ef',
      '--sx-rail': '#eceae3',
      '--sx-surface': '#fbfaf7',
      '--sx-elevated': '#eeece4',
      '--sx-hover': '#e4e1d8',
      '--sx-ink': '#141413',
      '--sx-ink-secondary': '#4a4945',
      '--sx-ink-muted': '#76746d',
      '--sx-hairline': '#dcd9cf',
      '--sx-border': '#cac6ba',
    },
  },
  sepia: {
    mode: 'light',
    vars: {
      '--sx-canvas': '#f5efe2',
      '--sx-rail': '#ede5d4',
      '--sx-surface': '#faf6ec',
      '--sx-elevated': '#efe7d6',
      '--sx-hover': '#e5dbc5',
      '--sx-ink': '#261f16',
      '--sx-ink-secondary': '#594d3c',
      '--sx-ink-muted': '#847660',
      '--sx-hairline': '#ddd2bc',
      '--sx-border': '#cbbda3',
    },
  },
  sage: {
    mode: 'light',
    vars: {
      '--sx-canvas': '#eff3ef',
      '--sx-rail': '#e6ece6',
      '--sx-surface': '#f9fbf9',
      '--sx-elevated': '#e7eee7',
      '--sx-hover': '#dbe5db',
      '--sx-ink': '#142017',
      '--sx-ink-secondary': '#3f5243',
      '--sx-ink-muted': '#677a6b',
      '--sx-hairline': '#d2ddd3',
      '--sx-border': '#bccbbd',
    },
  },
  obsidian: {
    mode: 'dark',
    vars: {
      '--sx-canvas': '#0c0d0f',
      '--sx-rail': '#111316',
      '--sx-surface': '#16181c',
      '--sx-elevated': '#1e2126',
      '--sx-hover': '#262a30',
      '--sx-ink': '#eceef2',
      '--sx-ink-secondary': '#a5acb8',
      '--sx-ink-muted': '#747b87',
      '--sx-hairline': '#242830',
      '--sx-border': '#323742',
    },
  },
  slate: {
    mode: 'dark',
    vars: {
      '--sx-canvas': '#131720',
      '--sx-rail': '#181d28',
      '--sx-surface': '#1d2330',
      '--sx-elevated': '#252c3b',
      '--sx-hover': '#2d3647',
      '--sx-ink': '#e6ebf5',
      '--sx-ink-secondary': '#a2aec4',
      '--sx-ink-muted': '#738099',
      '--sx-hairline': '#2a3242',
      '--sx-border': '#394459',
    },
  },
  nord: {
    mode: 'dark',
    vars: {
      '--sx-canvas': '#242933',
      '--sx-rail': '#292e39',
      '--sx-surface': '#2e3440',
      '--sx-elevated': '#3b4252',
      '--sx-hover': '#434c5e',
      '--sx-ink': '#eceff4',
      '--sx-ink-secondary': '#d8dee9',
      '--sx-ink-muted': '#9aa5b8',
      '--sx-hairline': '#3b4252',
      '--sx-border': '#4c566a',
    },
  },
};

const MANAGED_CSS_VARS = [
  '--sx-canvas',
  '--sx-rail',
  '--sx-surface',
  '--sx-elevated',
  '--sx-hover',
  '--sx-ink',
  '--sx-ink-secondary',
  '--sx-ink-muted',
  '--sx-hairline',
  '--sx-border',
  '--sx-accent',
  '--sx-signal',
  '--sx-signal-text',
  '--sx-signal-bg',
  '--sx-signal-border',
  '--sx-btn-primary-bg',
  '--sx-btn-primary-border',
  '--sx-btn-primary-hover',
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyMcpAppearanceToDom(appearance?: WorkspaceAppearance | null) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  for (const prop of MANAGED_CSS_VARS) root.style.removeProperty(prop);
  root.style.removeProperty('font-family');
  document.body.style.removeProperty('font-family');
  root.removeAttribute('data-sx-density');
  root.removeAttribute('data-sx-radius');

  if (!appearance) return;

  const presetKey = appearance.surface_preset && appearance.surface_preset !== 'default' ? appearance.surface_preset : null;
  const preset = presetKey ? SURFACE_PRESETS[presetKey] : null;
  const targetMode = appearance.theme_mode || preset?.mode;
  if (targetMode === 'dark' || targetMode === 'light') applyTheme(targetMode);

  if (preset) {
    for (const [k, v] of Object.entries(preset.vars)) root.style.setProperty(k, v);
  }

  if (appearance.accent_color && /^#[0-9a-fA-F]{6}$/.test(appearance.accent_color)) {
    const hex = appearance.accent_color;
    root.style.setProperty('--sx-accent', hex);
    root.style.setProperty('--sx-signal', hex);
    root.style.setProperty('--sx-signal-text', hex);
    root.style.setProperty('--sx-signal-bg', hexToRgba(hex, 0.14));
    root.style.setProperty('--sx-signal-border', hexToRgba(hex, 0.34));
    root.style.setProperty('--sx-btn-primary-bg', hex);
    root.style.setProperty('--sx-btn-primary-border', hex);
    root.style.setProperty('--sx-btn-primary-hover', hex);
  }

  if (appearance.font_family === 'serif') {
    const stack = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif';
    root.style.fontFamily = stack;
    document.body.style.fontFamily = stack;
  } else if (appearance.font_family === 'mono') {
    const stack = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    root.style.fontFamily = stack;
    document.body.style.fontFamily = stack;
  }

  if (appearance.density) root.setAttribute('data-sx-density', appearance.density);
  if (appearance.border_radius) root.setAttribute('data-sx-radius', appearance.border_radius);
}

export function broadcastMcpWorkspaceUpdate(workspace: McpWorkspaceConfig | null, rollbackCount = 0) {
  try {
    if (workspace) localStorage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify({ workspace, rollbackCount }));
    else localStorage.removeItem(WORKSPACE_CACHE_KEY);
  } catch {}
  applyMcpAppearanceToDom(workspace?.appearance);
  window.dispatchEvent(new CustomEvent('savantix:mcp-workspace-updated', { detail: { workspace, rollbackCount } }));
}

function loadIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return new Set(JSON.parse(raw));
  } catch {}
  return new Set();
}

function saveIdSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-400)));
  } catch {}
}

function toLocalDateStr(iso?: string): string {
  try {
    const d = iso ? new Date(iso) : new Date();
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
  } catch {}
  return new Date().toISOString().slice(0, 10);
}

export function useMcpWorkspaceSync() {
  const { user, isGuest, logs, goals, journalEntries, addLog, addGoal, addJournalEntry, forceSyncNow } = useAppContext();
  const actionsRef = useRef({ addLog, addGoal, addJournalEntry, forceSyncNow });
  actionsRef.current = { addLog, addGoal, addJournalEntry, forceSyncNow };
  const stateRef = useRef({ user, isGuest, logs, goals, journalEntries });
  stateRef.current = { user, isGuest, logs, goals, journalEntries };

  const [workspace, setWorkspace] = useState<McpWorkspaceConfig | null>(() => {
    try {
      const raw = localStorage.getItem(WORKSPACE_CACHE_KEY);
      if (raw) return JSON.parse(raw).workspace || null;
    } catch {}
    return null;
  });
  const [rollbackCount, setRollbackCount] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(WORKSPACE_CACHE_KEY);
      if (raw) return Number(JSON.parse(raw).rollbackCount) || 0;
    } catch {}
    return 0;
  });

  const mirrorFullSiteState = useCallback(async (data: any) => {
    const { user: activeUser, isGuest: activeGuest, logs: currentLogs, goals: currentGoals, journalEntries: currentJournal } = stateRef.current;

    // Wait until AppContext has an authenticated user (or guest session) so writes are never silently dropped
    if (activeUser || activeGuest) {
      const canonicalId = !activeGuest && activeUser?.email ? CloudSyncService.getCanonicalUid(activeUser.email) : '';
      const deletedLogIds = new Set<string>();
      if (canonicalId) {
        try {
          const rawDel = localStorage.getItem(`savantix_deleted_logs_${canonicalId}`);
          if (rawDel) for (const id of JSON.parse(rawDel)) deletedLogIds.add(String(id));
        } catch {}
      }
      const existingLogIds = new Set<string>((currentLogs || []).map((l: any) => String(l?.id || '')));
      const existingGoalIds = new Set<string>((currentGoals || []).map((g: any) => String(g?.id || '')));
      const existingJourIds = new Set<string>((currentJournal || []).map((j: any) => String(j?.id || '')));

      // 1. Mirror MCP Study Sessions into AppContext logs (Dashboard, Heatmap, Streak, Analytics)
      if (Array.isArray(data.recent_entries)) {
        for (const e of data.recent_entries.slice(0, 50)) {
          if (!e?.id) continue;
          const mirrorId = `mcp_${e.id}`;
          if (existingLogIds.has(mirrorId) || deletedLogIds.has(mirrorId)) continue;
          try {
            const created = await actionsRef.current.addLog({
              id: mirrorId,
              date: toLocalDateStr(e.created_at),
              createdAt: e.created_at || new Date().toISOString(),
              subject: e.subject || 'General',
              topic: e.topic || 'Study Session',
              subtopic: (e.subtopics && e.subtopics[0]) || e.source_ai || 'MCP',
              durationMinutes: Number(e.duration_min) || 25,
              problemsSolved: Number(e.problems_solved) || 0,
              mistakes: Array.isArray(e.mistakes_made) ? e.mistakes_made : [],
              efficiencyScore: Math.min(10, (Number(e.confidence) || 3) * 2),
              focusScore: Math.min(10, (Number(e.confidence) || 3) * 2),
              notes: e.summary || '',
              rawText: `[${e.source_ai || 'MCP'}] ${e.subject}: ${e.topic} - ${e.summary || ''}`,
            });
            if (created) existingLogIds.add(mirrorId);
          } catch {}
        }
      }

      // 2. Mirror MCP Goals into AppContext goals (/goals)
      if (Array.isArray(data.goals_items)) {
        for (const g of data.goals_items.slice(0, 30)) {
          if (!g?.id) continue;
          const mirrorId = `mcp_goal_${g.id}`;
          if (existingGoalIds.has(mirrorId)) continue;
          try {
            const created = await actionsRef.current.addGoal({
              id: mirrorId,
              title: g.title,
              description: g.description || '',
              category: g.category || 'General',
              priority: g.priority || 'Medium',
              targetDate: g.targetDate || null,
              completed: Boolean(g.completed),
            });
            if (created) existingGoalIds.add(mirrorId);
          } catch {}
        }
      }

      // 3. Mirror MCP Journal entries into AppContext journal (/journal)
      if (Array.isArray(data.journal)) {
        for (const j of data.journal.slice(0, 30)) {
          if (!j?.id) continue;
          const mirrorId = `mcp_jour_${j.id}`;
          if (existingJourIds.has(mirrorId)) continue;
          try {
            const created = await actionsRef.current.addJournalEntry({
              id: mirrorId,
              title: j.title,
              date: j.date,
              mood: j.mood || 4,
              wins: j.wins || '',
              struggles: j.struggles || '',
              content: j.content || '',
            });
            if (created) existingJourIds.add(mirrorId);
          } catch {}
        }
      }
    }

    // 4. Mirror Exam Countdowns into savantix_exam_targets (ExamCountdown + Analytics)
    if (Array.isArray(data.exam_targets) && data.exam_targets.length > 0) {
      try {
        const existing = JSON.parse(localStorage.getItem('savantix_exam_targets') || '[]');
        const map = new Map<string, any>();
        if (Array.isArray(existing)) for (const x of existing) map.set(x.id || x.name, x);
        for (const ex of data.exam_targets) map.set(ex.id || ex.name, ex);
        localStorage.setItem('savantix_exam_targets', JSON.stringify(Array.from(map.values())));
        window.dispatchEvent(new CustomEvent('savantix_cloud_synced'));
      } catch {}
    }

    // 5. Clean any legacy pollution in savantix_attendance_data_v1 and mirror MCP absences into Institutional Attendance (/attendance)
    try {
      const rawLegacy = localStorage.getItem('savantix_attendance_data_v1');
      if (rawLegacy) {
        const parsedLegacy = JSON.parse(rawLegacy);
        if (Array.isArray(parsedLegacy)) {
          const cleaned = parsedLegacy.filter((x: any) => x && typeof x.name === 'string' && typeof x.attended === 'number');
          if (cleaned.length !== parsedLegacy.length) {
            localStorage.setItem('savantix_attendance_data_v1', JSON.stringify(cleaned));
          }
        }
      }
    } catch {}

    if ((activeUser || activeGuest) && Array.isArray(data.attendance_records) && data.attendance_records.length > 0) {
      try {
        const userIdentifier = activeGuest ? 'guest' : (activeUser?.email || 'anonymous');
        const inst = loadInstitutionalState(userIdentifier);
        const deletedSet = new Set<string>(inst.deletedAbsenceDates || []);
        const absMap = new Map<string, any>();
        for (const a of inst.absences || []) {
          if (a?.date) absMap.set(a.date, a);
        }
        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        let changed = false;
        let addedCount = 0;

        for (const rec of data.attendance_records) {
          const dateStr = String(rec?.date || '').slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
          if (rec.status === 'absent' && !absMap.has(dateStr) && !deletedSet.has(dateStr)) {
            const dObj = new Date(`${dateStr}T00:00:00`);
            const dow = isNaN(dObj.getTime()) ? 'Weekday' : dayNames[dObj.getDay()];
            absMap.set(dateStr, {
              id: `mcp_${rec.id || dateStr}`,
              date: dateStr,
              dayOfWeek: dow,
              reason: rec.note || 'Logged via Cross-AI MCP',
              category: 'self_study',
              isPracticalDay: dow === 'Thursday' || dow === 'Friday',
              notes: `Synced from Savantix MCP (${rec.subject || 'School Day'})`,
            });
            changed = true;
            addedCount++;
          }
        }

        if (changed) {
          const nextAbsences = Array.from(absMap.values()).sort((a, b) => b.date.localeCompare(a.date));
          const prevHeld = Number(inst.profile?.workingDaysHeld) || 0;
          const nextHeld = Math.max(prevHeld + addedCount, nextAbsences.length);
          const nextState = {
            ...inst,
            absences: nextAbsences,
            profile: {
              ...inst.profile,
              workingDaysHeld: nextHeld,
              absentDays: nextAbsences.length,
              presentDays: Math.max(0, nextHeld - nextAbsences.length),
              totalWorkingDays: Math.max(Number(inst.profile?.totalWorkingDays) || 140, nextHeld),
            },
          };
          saveInstitutionalState(nextState, userIdentifier);
          window.dispatchEvent(new CustomEvent('savantix:attendance-updated', { detail: nextState }));
        }
      } catch {}
    }

    // 6. Execute unseen Remote UI Commands (navigate, open_microlog, open_aigateway, open_customizer, toggle_theme, force_sync)
    if (Array.isArray(data.remote_commands) && data.remote_commands.length > 0) {
      const executed = loadIdSet(EXECUTED_CMDS_KEY);
      let cmdDirty = false;
      const cutoff = Date.now() - 120000; // Only execute fresh commands from last 2 minutes
      for (const cmd of data.remote_commands) {
        if (!cmd?.id || executed.has(cmd.id)) continue;
        executed.add(cmd.id);
        cmdDirty = true;
        if (Date.parse(cmd.created_at || '') < cutoff) continue;
        if (cmd.action === 'navigate' && cmd.tab) {
          window.dispatchEvent(new CustomEvent('navigate', { detail: { tab: cmd.tab } }));
        } else if (cmd.action === 'open_microlog') {
          window.dispatchEvent(new CustomEvent('savantix_open_microlog'));
        } else if (cmd.action === 'open_aigateway') {
          window.dispatchEvent(new CustomEvent('savantix_open_ai_gateway', { detail: { open: true } }));
        } else if (cmd.action === 'open_customizer') {
          window.dispatchEvent(new CustomEvent('savantix_open_customizer'));
        } else if (cmd.action === 'toggle_theme') {
          toggleTheme();
        } else if (cmd.action === 'force_sync') {
          actionsRef.current.forceSyncNow().catch(() => {});
        }
      }
      if (cmdDirty) saveIdSet(EXECUTED_CMDS_KEY, executed);
    }
  }, []);

  const syncFromEdge = useCallback(async () => {
    try {
      let token = localStorage.getItem(MCP_TOKEN_KEY);
      if ((!token || token.length < 16) && !stateRef.current.isGuest && stateRef.current.user?.uid) {
        try {
          const idToken = await auth.currentUser?.getIdToken?.();
          if (idToken) {
            const tRes = await fetch('/api/mcp?action=account_token', {
              headers: { Authorization: `Bearer ${idToken}` },
            });
            const tData = await tRes.json();
            if (tData?.ok && typeof tData.token === 'string' && tData.token.length >= 16) {
              token = tData.token;
              localStorage.setItem(MCP_TOKEN_KEY, token);
            }
          }
        } catch {}
      }
      if (!token || token.length < 16) return;
      const res = await fetch(`/api/mcp?action=feed&token=${encodeURIComponent(token)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok) {
        if (data.workspace) {
          setWorkspace(data.workspace);
          setRollbackCount(Number(data.rollback_count) || 0);
          try {
            localStorage.setItem(
              WORKSPACE_CACHE_KEY,
              JSON.stringify({ workspace: data.workspace, rollbackCount: Number(data.rollback_count) || 0 })
            );
          } catch {}
          applyMcpAppearanceToDom(data.workspace.appearance);
        }
        await mirrorFullSiteState(data);
      }
    } catch {}
  }, [mirrorFullSiteState]);

  const triggerRollback = useCallback(async () => {
    try {
      const token = localStorage.getItem(MCP_TOKEN_KEY);
      if (!token || token.length < 16) return false;
      const res = await fetch(`/api/mcp?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: { name: 'savantix_manage_workspace', arguments: { action: 'rollback' } },
        }),
      });
      if (res.ok) {
        await syncFromEdge();
        window.dispatchEvent(new CustomEvent('savantix:mcp-force-refresh'));
        return true;
      }
    } catch {}
    return false;
  }, [syncFromEdge]);

  useEffect(() => {
    applyMcpAppearanceToDom(workspace?.appearance);
  }, [workspace?.appearance]);

  useEffect(() => {
    if (user?.uid || isGuest) {
      syncFromEdge();
    }
  }, [user?.uid, isGuest, syncFromEdge]);

  useEffect(() => {
    syncFromEdge();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') syncFromEdge();
    }, 10000);
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && 'workspace' in detail) {
        setWorkspace(detail.workspace || null);
        setRollbackCount(Number(detail.rollbackCount) || 0);
        applyMcpAppearanceToDom(detail.workspace?.appearance);
      }
    };
    window.addEventListener('savantix:mcp-workspace-updated', onCustom);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('savantix:mcp-workspace-updated', onCustom);
    };
  }, [syncFromEdge]);

  return { workspace, rollbackCount, triggerRollback, syncFromEdge };
}
