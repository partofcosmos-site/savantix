import { useEffect, useState, useCallback } from 'react';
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
import { applyTheme } from './themeManager';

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
  const key = slug.trim().toLowerCase();
  return ICON_REGISTRY[key] || fallback;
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

  // Clear previously injected inline overrides so switching back to default is spotless
  for (const prop of MANAGED_CSS_VARS) {
    root.style.removeProperty(prop);
  }
  root.style.removeProperty('font-family');
  document.body.style.removeProperty('font-family');
  root.removeAttribute('data-sx-density');
  root.removeAttribute('data-sx-radius');

  if (!appearance) return;

  const presetKey = appearance.surface_preset && appearance.surface_preset !== 'default' ? appearance.surface_preset : null;
  const preset = presetKey ? SURFACE_PRESETS[presetKey] : null;

  const targetMode = appearance.theme_mode || preset?.mode;
  if (targetMode === 'dark' || targetMode === 'light') {
    applyTheme(targetMode);
  }

  if (preset) {
    for (const [k, v] of Object.entries(preset.vars)) {
      root.style.setProperty(k, v);
    }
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
    if (workspace) {
      localStorage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify({ workspace, rollbackCount }));
    } else {
      localStorage.removeItem(WORKSPACE_CACHE_KEY);
    }
  } catch {}
  applyMcpAppearanceToDom(workspace?.appearance);
  window.dispatchEvent(
    new CustomEvent('savantix:mcp-workspace-updated', { detail: { workspace, rollbackCount } })
  );
}

export function useMcpWorkspaceSync() {
  const [workspace, setWorkspace] = useState<McpWorkspaceConfig | null>(() => {
    try {
      const raw = localStorage.getItem(WORKSPACE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return parsed.workspace || null;
      }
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

  const syncFromEdge = useCallback(async () => {
    try {
      const token = localStorage.getItem(MCP_TOKEN_KEY);
      if (!token || token.length < 16) return;
      const res = await fetch(`/api/mcp?action=feed&token=${encodeURIComponent(token)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && data.workspace) {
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
    } catch {}
  }, []);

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
    syncFromEdge();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') syncFromEdge();
    }, 15000);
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
