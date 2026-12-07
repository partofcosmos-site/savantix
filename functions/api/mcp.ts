import firebaseConfig from '../../firebase-applet-config.json';

async function verifyFirebaseIdToken(request: Request): Promise<{ uid: string; email: string } | null> {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.toLowerCase().startsWith('bearer ')) return null;
  const idToken = auth.slice(7).trim();
  if (!idToken || idToken.length < 40) return null;
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const u = data?.users?.[0];
    if (!u?.localId) return null;
    return { uid: String(u.localId), email: String(u.email || u.localId).toLowerCase() };
  } catch {
    return null;
  }
}

// Cloudflare Pages Function: /api/mcp (v4.0 — Full-Site Omnipotent Savantix MCP Control Plane)
// Privacy-first, multi-tenant Streamable HTTP JSON-RPC 2.0 MCP Server (16 Tools).
// Gives any connected LLM (Gemini, ChatGPT, Claude) safe, reversible full control over EVERY Savantix feature:
// Sitemap & Hidden Features Discovery, Live UI/Theme/Icon/Nav Customization (+15-rev Rollback),
// Flashcards (3-state Solid/Shaky/Blank), Study Materials Vault, Tasks & Blocks,
// Journal (/journal), Goals & Exam Countdowns (/goals + Dashboard), Attendance (/attendance),
// Study Planner (/planner), High-Precision Telemetry (Dashboard/Heatmap/Analytics), Weak Spots,
// and Live Remote UI Actions (navigate, open_microlog, open_aigateway, open_customizer, toggle_theme, force_sync).

interface Env {
  SAVANTIX_SYNC_KV: KVNamespace;
}

interface StudyEntry {
  id: string;
  source_ai: string;
  subject: string;
  topic: string;
  subtopics: string[];
  exam_track: string;
  activity_type: string;
  duration_min: number;
  problems_attempted: number;
  problems_solved: number;
  summary: string;
  formulas_or_takeaways: string[];
  mistakes_made: string[];
  weak_spots: string[];
  confidence: number;
  next_review_at: string;
  source_title?: string;
  source_url?: string;
  created_at: string;
}

interface WeakSpot {
  topic: string;
  subject: string;
  source_ai: string;
  mastered: boolean;
  added_at: string;
  mastered_at?: string;
}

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
  mode: 'retrieval' | 'problem_solving' | 'revision' | 'lecture' | 'general';
  completed: boolean;
  source_ai: string;
  created_at: string;
}

interface JournalItem {
  id: string;
  title: string;
  date: string;
  mood: number;
  wins: string;
  struggles: string;
  content: string;
  source_ai: string;
  created_at: string;
}

interface GoalItem {
  id: string;
  title: string;
  description: string;
  category: 'Physics' | 'Math' | 'Chemistry' | 'Mock Tests' | 'General';
  priority: 'Urgent' | 'High' | 'Medium' | 'Low';
  targetDate?: string;
  completed: boolean;
  source_ai: string;
  created_at: string;
}

interface ExamTargetItem {
  id: string;
  name: string;
  targetDate: string;
  targetHours: number;
  completedHours: number;
  category: 'Physics' | 'Math' | 'Chemistry' | 'General';
}

interface AttendanceRecordItem {
  id: string;
  date: string;
  subject: string;
  status: 'present' | 'absent' | 'holiday';
  note?: string;
  created_at: string;
}

interface PlannerBlockItem {
  id: string;
  title: string;
  subject: string;
  date: string;
  start_time?: string;
  duration_min: number;
  completed: boolean;
  priority: 'high' | 'medium' | 'low';
  created_at: string;
}

interface RemoteCommand {
  id: string;
  action: 'navigate' | 'open_microlog' | 'open_aigateway' | 'open_customizer' | 'toggle_theme' | 'force_sync';
  tab?: string;
  created_at: string;
}

interface NavOverride {
  label?: string;
  icon?: string;
  hidden?: boolean;
}

interface CustomSidebarLink {
  label: string;
  href: string;
  icon?: string;
}

interface WorkspaceAppearance {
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

interface WorkspaceConfig {
  exam_target?: string;
  exam_date?: string;
  school_days_per_week?: 5 | 6;
  focus_banner?: string;
  goals: string[];
  appearance?: WorkspaceAppearance;
  rev: number;
}

interface StudyStore {
  entries: StudyEntry[];
  weak_spots: WeakSpot[];
  decks: FlashcardDeck[];
  materials: StudyMaterial[];
  tasks: WorkspaceTask[];
  journal: JournalItem[];
  goals_items: GoalItem[];
  exam_targets: ExamTargetItem[];
  attendance_records: AttendanceRecordItem[];
  planner_blocks: PlannerBlockItem[];
  remote_commands: RemoteCommand[];
  workspace: WorkspaceConfig;
  rollback_stack: Array<{ rev: number; saved_at: string; note: string; workspace: WorkspaceConfig }>;
  updated_at: string;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version, Accept',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id, MCP-Protocol-Version',
  'Content-Type': 'application/json; charset=utf-8',
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function hasForbiddenKeys(obj: unknown): boolean {
  if (!obj || typeof obj !== 'object') return false;
  for (const k of Object.keys(obj as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasForbiddenKeys((obj as Record<string, unknown>)[k])) return true;
  }
  return false;
}

const ALLOWED_ICONS = new Set([
  'atom', 'award', 'chart', 'book', 'brain', 'calendar', 'clock', 'code',
  'compass', 'cpu', 'flame', 'flask', 'globe', 'graduation-cap', 'layers',
  'dashboard', 'heart', 'network', 'pen', 'rocket', 'settings', 'shield',
  'sparkles', 'star', 'target', 'terminal', 'zap',
]);

const ALLOWED_TABS = new Set([
  'dashboard', 'attendance', 'planner', 'pomodoro', 'analytics',
  'mcp', 'goals', 'journal', 'settings', 'feedback',
]);

const UNHIDEABLE_TABS = new Set(['mcp', 'settings']);
const ALLOWED_PRESETS = new Set(['default', 'paper', 'obsidian', 'slate', 'sage', 'sepia', 'nord']);
const ALLOWED_FONTS = new Set(['sans', 'serif', 'mono']);
const ALLOWED_DENSITIES = new Set(['compact', 'comfortable', 'spacious']);
const ALLOWED_RADII = new Set(['sharp', 'subtle', 'rounded']);

const SAVANTIX_SITEMAP = {
  base_url: 'https://savantix.pages.dev',
  routes: [
    { tab: 'dashboard', path: '/', name: 'Overview Dashboard', features: ['StudyHeatmap', 'ElasticStreak', 'ExamCountdown', 'DailyAgendaDesk', 'InsightsPanel', 'LiveStudyRoomCard'] },
    { tab: 'attendance', path: '/attendance', name: 'Institutional Attendance Tracker', features: ['Subject Attendance Log', '75% Regulator', 'Holiday Calendar', 'Timetable'] },
    { tab: 'planner', path: '/planner', name: 'Study Planner', features: ['Spaced Study Blocks', 'Weekly Schedule', 'Priority Queue'] },
    { tab: 'pomodoro', path: '/pomodoro', name: 'Focus Timer & Deep Work Fortress', features: ['Pomodoro Timer', 'DeepWorkFortress Fullscreen Mode', 'DistractionFreeYouTubePlayer', 'Ambient Focus Audio'] },
    { tab: 'analytics', path: '/analytics', name: 'Study Analytics', features: ['Subject Breakdown', 'Accuracy Trends', 'Exam Readiness', 'Time Distribution'] },
    { tab: 'mcp', path: '/mcp', name: 'Cross-AI MCP Studio', features: ['Flashcards (Solid/Shaky/Blank + Anki CSV)', 'Study Vault', 'Tasks & Blocks', 'Live UI Customizer & 15-Rev Rollback', 'Telemetry & Weak Spots'] },
    { tab: 'goals', path: '/goals', name: 'Goals & Milestones', features: ['Categorized Study Goals', 'Priority Filters', 'Completion Tracking'] },
    { tab: 'journal', path: '/journal', name: 'Reflection Journal', features: ['Daily Mood (1-5)', 'Wins & Struggles', 'Searchable Reflections'] },
    { tab: 'settings', path: '/settings', name: 'Settings & Cloud Sync', features: ['Profile', 'Target Exams', 'Cloud Sync Controls', 'Data Backup/Export'] },
    { tab: 'feedback', path: '/feedback', name: 'Contact & Diagnostics', features: ['Diagnostics', 'Feedback Form'] },
  ],
  hidden_and_deeplink_features: [
    { id: 'microlog', url: 'https://savantix.pages.dev/?action=microlog', shortcut: 'Ctrl+K or Alt+L', remote_action: 'open_microlog', description: 'Quick Study Micro-Logger modal accessible from anywhere' },
    { id: 'aigateway', url: 'https://savantix.pages.dev/?action=aigateway', shortcut: 'Alt+G', remote_action: 'open_aigateway', description: 'Built-in AI Solver Gateway modal' },
    { id: 'customizer', event: 'savantix_open_customizer', remote_action: 'open_customizer', description: 'AI Workspace Customizer modal' },
    { id: 'deep_work_fortress', route: '/pomodoro', description: 'Fullscreen distraction-free Deep Work Fortress lock-in mode' },
    { id: 'triage_mode', route: '/', description: 'Rapid study triage & backlog prioritization drawer' },
    { id: 'youtube_focus_player', route: '/pomodoro', description: 'Distraction-free YouTube lecture/ambient player' },
    { id: 'theme_toggle', shortcut: 'Alt+T', remote_action: 'toggle_theme', description: 'Instant dark/light mode switch' },
    { id: 'shortcuts_overlay', shortcut: '?', description: 'Global keyboard shortcuts overlay' },
    { id: 'tab_jump', shortcut: 'Alt+1..9', description: 'Instant keyboard jump across all primary tabs' },
  ],
  ecosystem_links: [
    { name: 'STEM Solver', url: 'https://partofcosmos.pages.dev/stem-solver/' },
    { name: 'Concept Graph', url: 'https://partofcosmos.pages.dev/concept-graph/' },
    { name: 'Flashcards', url: 'https://partofcosmos.pages.dev/flashcards/' },
    { name: 'AI Council', url: 'https://partofcosmos.pages.dev/ai/council' },
    { name: 'AuthorOS', url: 'https://partofcosmos.pages.dev/author-os/' },
  ],
};

function sanitizeAppearancePatch(existing: WorkspaceAppearance | undefined, raw: Record<string, unknown>): WorkspaceAppearance {
  const next: WorkspaceAppearance = existing ? JSON.parse(JSON.stringify(existing)) : {};
  if (typeof raw.brand_name === 'string') {
    const clean = raw.brand_name.trim().slice(0, 32);
    if (clean) next.brand_name = clean;
    else delete next.brand_name;
  }
  if (typeof raw.brand_icon === 'string') {
    const slug = raw.brand_icon.trim().toLowerCase();
    if (slug === '' || slug === 'none') delete next.brand_icon;
    else if (ALLOWED_ICONS.has(slug)) next.brand_icon = slug;
  }
  if (raw.theme_mode === 'dark' || raw.theme_mode === 'light') next.theme_mode = raw.theme_mode;
  if (typeof raw.surface_preset === 'string' && ALLOWED_PRESETS.has(raw.surface_preset)) {
    next.surface_preset = raw.surface_preset as WorkspaceAppearance['surface_preset'];
  }
  if (typeof raw.accent_color === 'string') {
    const hex = raw.accent_color.trim();
    if (hex === '' || hex === 'default') delete next.accent_color;
    else if (/^#[0-9a-fA-F]{6}$/.test(hex)) next.accent_color = hex.toLowerCase();
  }
  if (typeof raw.font_family === 'string' && ALLOWED_FONTS.has(raw.font_family)) {
    next.font_family = raw.font_family as WorkspaceAppearance['font_family'];
  }
  if (typeof raw.density === 'string' && ALLOWED_DENSITIES.has(raw.density)) {
    next.density = raw.density as WorkspaceAppearance['density'];
  }
  if (typeof raw.border_radius === 'string' && ALLOWED_RADII.has(raw.border_radius)) {
    next.border_radius = raw.border_radius as WorkspaceAppearance['border_radius'];
  }
  if (raw.nav_overrides && typeof raw.nav_overrides === 'object' && !Array.isArray(raw.nav_overrides)) {
    const merged: Record<string, NavOverride> = { ...(next.nav_overrides || {}) };
    for (const [tabId, cfg] of Object.entries(raw.nav_overrides as Record<string, any>)) {
      if (!ALLOWED_TABS.has(tabId) || !cfg || typeof cfg !== 'object') continue;
      const cur: NavOverride = { ...(merged[tabId] || {}) };
      if (typeof cfg.label === 'string') {
        const lbl = cfg.label.trim().slice(0, 28);
        if (lbl) cur.label = lbl;
        else delete cur.label;
      }
      if (typeof cfg.icon === 'string') {
        const ic = cfg.icon.trim().toLowerCase();
        if (ic === '' || ic === 'default') delete cur.icon;
        else if (ALLOWED_ICONS.has(ic)) cur.icon = ic;
      }
      if (typeof cfg.hidden === 'boolean' && !UNHIDEABLE_TABS.has(tabId)) cur.hidden = cfg.hidden;
      merged[tabId] = cur;
    }
    next.nav_overrides = merged;
  }
  if (Array.isArray(raw.custom_links)) {
    next.custom_links = raw.custom_links
      .filter((item: any) => item && typeof item.label === 'string' && typeof item.href === 'string' && /^https:\/\//i.test(item.href.trim()))
      .slice(0, 8)
      .map((item: any) => ({
        label: item.label.trim().slice(0, 32),
        href: item.href.trim().slice(0, 300),
        icon: typeof item.icon === 'string' && ALLOWED_ICONS.has(item.icon.trim().toLowerCase()) ? item.icon.trim().toLowerCase() : 'globe',
      }));
  }
  return next;
}

export const MCP_TOOLS = [
  {
    name: 'savantix_get_sitemap_and_features',
    annotations: { readOnlyHint: true, destructiveHint: false },
    description:
      'Discover the complete Savantix website sitemap, every route (/ through /feedback), every hidden/deep-link feature (/?action=microlog, /?action=aigateway, DeepWorkFortress, AIWorkspaceCustomizer, TriageMode, DistractionFreeYouTubePlayer, ExamCountdown), keyboard shortcuts, ecosystem links, and live counts of the user\'s data across all modules.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'savantix_trigger_action',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      'Remote-control the user\'s open Savantix browser tab live: navigate to any route/tab, open hidden modals (microlog, aigateway, customizer), toggle dark/light theme, or force cloud sync.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['navigate', 'open_microlog', 'open_aigateway', 'open_customizer', 'toggle_theme', 'force_sync'] },
        tab: { type: 'string', enum: ['dashboard', 'attendance', 'planner', 'pomodoro', 'analytics', 'mcp', 'goals', 'journal', 'settings', 'feedback'], description: 'Required when action=navigate' },
      },
      required: ['action'],
    },
  },
  {
    name: 'savantix_customize_ui',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description:
      'Customize the user\'s personal live version of the Savantix website — theme mode, surface preset (paper, sepia, sage, obsidian, slate, nord, default), accent hex color, typography (sans/serif/mono), density, border radius, custom workspace brand name & logo icon, sidebar tab labels/icons/visibility, and custom sidebar links. Includes 15-rev immutable 1-click rollback.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['update', 'reset', 'rollback', 'get'] },
        brand_name: { type: 'string' },
        brand_icon: {
          type: 'string',
          enum: ['none', 'atom', 'award', 'chart', 'book', 'brain', 'calendar', 'clock', 'code', 'compass', 'cpu', 'flame', 'flask', 'globe', 'graduation-cap', 'layers', 'dashboard', 'heart', 'network', 'pen', 'rocket', 'settings', 'shield', 'sparkles', 'star', 'target', 'terminal', 'zap'],
        },
        theme_mode: { type: 'string', enum: ['dark', 'light'] },
        surface_preset: { type: 'string', enum: ['default', 'paper', 'sepia', 'sage', 'obsidian', 'slate', 'nord'] },
        accent_color: { type: 'string' },
        font_family: { type: 'string', enum: ['sans', 'serif', 'mono'] },
        density: { type: 'string', enum: ['compact', 'comfortable', 'spacious'] },
        border_radius: { type: 'string', enum: ['sharp', 'subtle', 'rounded'] },
        nav_overrides: { type: 'object' },
        custom_links: {
          type: 'array',
          items: {
            type: 'object',
            properties: { label: { type: 'string' }, href: { type: 'string' }, icon: { type: 'string' } },
            required: ['label', 'href'],
          },
        },
        note: { type: 'string' },
      },
      required: ['action'],
    },
  },
  {
    name: 'savantix_manage_journal',
    annotations: { readOnlyHint: false, destructiveHint: true },
    description: 'Full control over Savantix Reflection Journal (/journal): add daily entries (title, date, mood 1-5, wins, struggles, content), list, or delete.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'list', 'delete'] },
        entry_id: { type: 'string' },
        title: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD' },
        mood: { type: 'number', description: '1 (Rough) to 5 (Great)' },
        wins: { type: 'string' },
        struggles: { type: 'string' },
        content: { type: 'string' },
        source_ai: { type: 'string', enum: ['gemini', 'chatgpt', 'claude', 'other'] },
      },
      required: ['action'],
    },
  },
  {
    name: 'savantix_manage_goals_and_exams',
    annotations: { readOnlyHint: false, destructiveHint: true },
    description: 'Full control over Savantix Goals (/goals) AND Dashboard/Analytics Exam Countdowns (ExamCountdown): add/complete/delete goals, or add/update/delete exam countdown targets.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add_goal', 'complete_goal', 'delete_goal', 'set_exam_countdown', 'delete_exam_countdown', 'list'] },
        id: { type: 'string' },
        title: { type: 'string', description: 'Goal title or Exam name' },
        description: { type: 'string' },
        category: { type: 'string', enum: ['Physics', 'Math', 'Chemistry', 'Mock Tests', 'General'] },
        priority: { type: 'string', enum: ['Urgent', 'High', 'Medium', 'Low'] },
        targetDate: { type: 'string', description: 'YYYY-MM-DD' },
        targetHours: { type: 'number', description: 'For exam countdown' },
        completedHours: { type: 'number', description: 'For exam countdown' },
        source_ai: { type: 'string', enum: ['gemini', 'chatgpt', 'claude', 'other'] },
      },
      required: ['action'],
    },
  },
  {
    name: 'savantix_manage_attendance_and_planner',
    annotations: { readOnlyHint: false, destructiveHint: true },
    description: 'Full control over Savantix Attendance Tracker (/attendance) and Study Planner (/planner): mark attendance (present/absent/holiday), list attendance, or add/complete/delete planner study blocks.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['mark_attendance', 'list_attendance', 'add_planner_block', 'complete_planner_block', 'delete_planner_block', 'list_planner'] },
        id: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD' },
        subject: { type: 'string' },
        status: { type: 'string', enum: ['present', 'absent', 'holiday'] },
        note: { type: 'string' },
        title: { type: 'string' },
        start_time: { type: 'string', description: 'e.g., 17:00' },
        duration_min: { type: 'number' },
        priority: { type: 'string', enum: ['high', 'medium', 'low'] },
      },
      required: ['action'],
    },
  },
  {
    name: 'savantix_create_flashcard_deck',
    annotations: { readOnlyHint: false, destructiveHint: false },
    _meta: { ui: { resourceUri: 'ui://savantix/flashcards' } },
    description: 'Create or append to a spaced-repetition flashcard deck in Savantix with interactive flip, Solid/Shaky/Blank grading, and Anki CSV export.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subject: { type: 'string' },
        exam_track: { type: 'string' },
        source_ai: { type: 'string', enum: ['gemini', 'chatgpt', 'claude', 'other'] },
        cards: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              front: { type: 'string' },
              back: { type: 'string' },
              hint: { type: 'string' },
              formula: { type: 'string' },
            },
            required: ['front', 'back'],
          },
        },
      },
      required: ['title', 'subject', 'cards'],
    },
  },
  {
    name: 'savantix_grade_flashcard',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: 'Grade a flashcard using Dunlosky 3-state retrieval recall ("solid", "shaky", or "blank").',
    inputSchema: {
      type: 'object',
      properties: {
        deck_id: { type: 'string' },
        card_id: { type: 'string' },
        recall_state: { type: 'string', enum: ['solid', 'shaky', 'blank'] },
      },
      required: ['deck_id', 'card_id', 'recall_state'],
    },
  },
  {
    name: 'savantix_save_study_material',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: 'Publish a formula sheet, derivation, concept note, cheat sheet, or problem set directly to the Savantix Study Vault.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subject: { type: 'string' },
        kind: { type: 'string', enum: ['formula_sheet', 'derivation', 'concept_note', 'cheat_sheet', 'problem_set'] },
        source_ai: { type: 'string', enum: ['gemini', 'chatgpt', 'claude', 'other'] },
        content_markdown: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['title', 'subject', 'content_markdown'],
    },
  },
  {
    name: 'savantix_manage_tasks',
    annotations: { readOnlyHint: false, destructiveHint: true },
    description: 'Add, complete, uncomplete, delete, or list Savantix study tasks & spaced retrieval blocks.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'complete', 'uncomplete', 'delete', 'list'] },
        task_id: { type: 'string' },
        title: { type: 'string' },
        subject: { type: 'string' },
        due_date: { type: 'string' },
        scheduled_slot: { type: 'string' },
        duration_min: { type: 'number' },
        mode: { type: 'string', enum: ['retrieval', 'problem_solving', 'revision', 'lecture', 'general'] },
        source_ai: { type: 'string', enum: ['gemini', 'chatgpt', 'claude', 'other'] },
      },
      required: ['action'],
    },
  },
  {
    name: 'savantix_manage_workspace',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: 'Update workspace settings (exam_target, exam_date, school_days_per_week, focus_banner, goals, appearance) with 15-rev rollback.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['update', 'rollback', 'get'] },
        exam_target: { type: 'string' },
        exam_date: { type: 'string' },
        school_days_per_week: { type: 'number', enum: [5, 6] },
        focus_banner: { type: 'string' },
        goals: { type: 'array', items: { type: 'string' } },
        appearance: { type: 'object' },
        note: { type: 'string' },
      },
      required: ['action'],
    },
  },
  {
    name: 'savantix_log_study_session',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: 'Log a high-precision study session that automatically updates Dashboard, StudyHeatmap, ElasticStreak, Analytics, and Cross-AI MCP.',
    inputSchema: {
      type: 'object',
      properties: {
        source_ai: { type: 'string', enum: ['gemini', 'chatgpt', 'claude', 'youtube', 'google_ai_mode', 'other'] },
        subject: { type: 'string' },
        topic: { type: 'string' },
        subtopics: { type: 'array', items: { type: 'string' } },
        exam_track: { type: 'string' },
        activity_type: { type: 'string', enum: ['concept_learning', 'problem_solving', 'derivation', 'revision', 'mock_test', 'video_lecture', 'debugging'] },
        duration_min: { type: 'number' },
        problems_attempted: { type: 'number' },
        problems_solved: { type: 'number' },
        summary: { type: 'string' },
        formulas_or_takeaways: { type: 'array', items: { type: 'string' } },
        mistakes_made: { type: 'array', items: { type: 'string' } },
        weak_spots: { type: 'array', items: { type: 'string' } },
        confidence: { type: 'number' },
        next_review_days: { type: 'number' },
        source_title: { type: 'string' },
        source_url: { type: 'string' },
      },
      required: ['source_ai', 'subject', 'topic', 'summary'],
    },
  },
  {
    name: 'savantix_get_study_summary',
    annotations: { readOnlyHint: true, destructiveHint: false },
    _meta: { ui: { resourceUri: 'ui://savantix/dashboard' } },
    description: 'Retrieve full live state across ALL Savantix modules (telemetry, decks, materials, tasks, journal, goals, exam countdowns, attendance, planner, workspace & appearance, due reviews, weak spots).',
    inputSchema: { type: 'object', properties: { limit: { type: 'number' } } },
  },
  {
    name: 'savantix_get_weak_spots',
    annotations: { readOnlyHint: true, destructiveHint: false },
    description: 'List unresolved weak concepts and recent mistake patterns across all connected AIs.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'savantix_get_due_reviews',
    annotations: { readOnlyHint: true, destructiveHint: false },
    description: 'Return all study topics and flashcards whose spaced-repetition review is due today or overdue.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'savantix_mark_mastered',
    annotations: { readOnlyHint: false, destructiveHint: false },
    description: 'Mark a weak concept as mastered in the user\'s private Savantix study record.',
    inputSchema: {
      type: 'object',
      properties: { topic: { type: 'string' } },
      required: ['topic'],
    },
  },
];


export const MCP_UI_RESOURCES = [
  {
    uri: 'ui://savantix/dashboard',
    name: 'Savantix Study Dashboard',
    description: 'Zero-network interactive study telemetry, subject breakdown, and weak-spot summary card (SEP-1865 MCP App).',
    mimeType: 'text/html;profile=mcp-app',
  },
  {
    uri: 'ui://savantix/flashcards',
    name: 'Savantix Flashcard Trainer',
    description: 'Zero-network interactive 3-state (Solid/Shaky/Blank) flashcard flip widget (SEP-1865 MCP App).',
    mimeType: 'text/html;profile=mcp-app',
  },
];

function renderDashboardMcpAppHtml(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Savantix Study Dashboard</title>
<style>
  *{box-sizing:border-box}body{margin:0;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;padding:16px}
  .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
  .tag{font:600 11px ui-monospace,monospace;text-transform:uppercase;color:#fb923c;background:rgba(234,88,12,.14);border:1px solid rgba(234,88,12,.35);padding:3px 8px;border-radius:999px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:14px}
  .kpi{background:#18181b;border:1px solid #27272a;border-radius:10px;padding:12px}
  .k{font-size:11px;color:#a1a1aa;text-transform:uppercase}.v{font-size:22px;font-weight:700;margin-top:4px;color:#e4e4e7}
  .box{background:#18181b;border:1px solid #27272a;border-radius:10px;padding:12px;margin-bottom:10px}
  .title{font-size:12px;font-weight:600;color:#d4d4d8;margin-bottom:8px}
  ul{margin:0;padding-left:18px;font-size:13px;color:#a1a1aa;line-height:1.5}
</style></head><body>
  <div class="hdr"><strong>Savantix Telemetry</strong><span class="tag">SEP-1865 Zero-Network</span></div>
  <div class="grid" id="kpis">
    <div class="kpi"><div class="k">Sessions</div><div class="v" id="v-sessions">—</div></div>
    <div class="kpi"><div class="k">Minutes</div><div class="v" id="v-minutes">—</div></div>
    <div class="kpi"><div class="k">Accuracy</div><div class="v" id="v-acc">—</div></div>
    <div class="kpi"><div class="k">Weak Spots</div><div class="v" id="v-weak">—</div></div>
  </div>
  <div class="box"><div class="title">Open Weak Spots</div><ul id="weak-list"><li>Waiting for tool result...</li></ul></div>
  <script>
    (function(){
      function render(d){
        if(!d||typeof d!=='object') return;
        document.getElementById('v-sessions').textContent=String(d.total_sessions??0);
        document.getElementById('v-minutes').textContent=String(d.total_minutes??0);
        document.getElementById('v-acc').textContent=d.accuracy_pct!=null?(d.accuracy_pct+'%'):'N/A';
        var ws=Array.isArray(d.open_weak_spots)?d.open_weak_spots:[];
        document.getElementById('v-weak').textContent=String(ws.length);
        var ul=document.getElementById('weak-list');
        ul.textContent='';
        if(!ws.length){var li=document.createElement('li');li.textContent='All logged concepts mastered.';ul.appendChild(li);return;}
        ws.slice(0,8).forEach(function(w){var li=document.createElement('li');li.textContent=(w.subject||'General')+': '+(w.topic||'');ul.appendChild(li);});
      }
      window.addEventListener('message',function(ev){
        var m=ev.data; if(!m||typeof m!=='object') return;
        var p=m.params||m.result||m;
        var txt=p&&p.content&&p.content[0]&&p.content[0].text;
        try{render(txt?JSON.parse(txt):p);}catch(e){}
      });
    })();
  </script>
</body></html>`;
}

function renderFlashcardsMcpAppHtml(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Savantix Flashcards</title>
<style>
  *{box-sizing:border-box}body{margin:0;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;padding:16px}
  .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
  .tag{font:600 11px ui-monospace,monospace;text-transform:uppercase;color:#818cf8;background:rgba(99,102,241,.16);border:1px solid rgba(99,102,241,.35);padding:3px 8px;border-radius:999px}
  .card{background:#18181b;border:1px solid #27272a;border-radius:12px;padding:18px;min-height:130px;cursor:pointer}
  .lbl{font-size:11px;text-transform:uppercase;color:#71717a;margin-bottom:6px}
  .txt{font-size:15px;line-height:1.5;color:#fafafa}
  .bar{display:flex;gap:8px;margin-top:12px}
  button{flex:1;padding:8px 10px;border-radius:8px;border:1px solid #3f3f46;background:#27272a;color:#f4f4f5;font-weight:600;font-size:12px;cursor:pointer}
  .solid{border-color:#15803d;color:#86efac}.shaky{border-color:#a16207;color:#fde047}.blank{border-color:#b91c1c;color:#fca5a5}
</style></head><body>
  <div class="hdr"><strong id="deck-title">Savantix Flashcard Deck</strong><span class="tag" id="counter">0 / 0</span></div>
  <div class="card" id="card"><div class="lbl" id="side-lbl">Front (tap to flip)</div><div class="txt" id="card-text">Waiting for flashcard deck payload...</div></div>
  <div class="bar">
    <button class="blank" data-grade="blank">Blank</button>
    <button class="shaky" data-grade="shaky">Shaky</button>
    <button class="solid" data-grade="solid">Solid</button>
  </div>
  <script>
    (function(){
      var cards=[],idx=0,flipped=false;
      function draw(){
        var c=cards[idx];
        document.getElementById('counter').textContent=cards.length?((idx+1)+' / '+cards.length):'0 / 0';
        if(!c){return;}
        document.getElementById('side-lbl').textContent=flipped?'Back (tap to flip)':'Front (tap to flip)';
        document.getElementById('card-text').textContent=flipped?(c.back||''):(c.front||'');
      }
      document.getElementById('card').addEventListener('click',function(){if(!cards.length)return;flipped=!flipped;draw();});
      document.querySelectorAll('button[data-grade]').forEach(function(b){
        b.addEventListener('click',function(){if(!cards.length)return;idx=(idx+1)%cards.length;flipped=false;draw();});
      });
      window.addEventListener('message',function(ev){
        var m=ev.data; if(!m||typeof m!=='object') return;
        var p=m.params||m.result||m;
        var txt=p&&p.content&&p.content[0]&&p.content[0].text;
        try{
          var d=txt?JSON.parse(txt):p;
          if(d.title) document.getElementById('deck-title').textContent=d.title;
          if(Array.isArray(d.cards)&&d.cards.length){cards=d.cards;idx=0;flipped=false;draw();}
        }catch(e){}
      });
    })();
  </script>
</body></html>`;
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

function extractToken(request: Request): string {
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return (new URL(request.url).searchParams.get('token') || '').trim();
}

function cleanStrList(val: unknown, maxItems = 10, maxLen = 160): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((x) => String(x || '').trim().slice(0, maxLen)).filter(Boolean).slice(0, maxItems);
}

function pushRollbackSnapshot(store: StudyStore, nowIso: string, note: string) {
  store.rollback_stack.push({
    rev: store.workspace.rev || 1,
    saved_at: nowIso,
    note: note.slice(0, 120),
    workspace: JSON.parse(JSON.stringify(store.workspace)),
  });
  if (store.rollback_stack.length > 15) store.rollback_stack = store.rollback_stack.slice(-15);
}

async function loadStore(kv: KVNamespace, key: string): Promise<StudyStore> {
  const raw = await kv.get(key);
  const empty: StudyStore = {
    entries: [],
    weak_spots: [],
    decks: [],
    materials: [],
    tasks: [],
    journal: [],
    goals_items: [],
    exam_targets: [],
    attendance_records: [],
    planner_blocks: [],
    remote_commands: [],
    workspace: { goals: [], rev: 1 },
    rollback_stack: [],
    updated_at: new Date().toISOString(),
  };
  if (!raw) return empty;
  try {
    const p = JSON.parse(raw) as Partial<StudyStore>;
    return {
      entries: Array.isArray(p.entries) ? p.entries : [],
      weak_spots: Array.isArray(p.weak_spots) ? p.weak_spots : [],
      decks: Array.isArray(p.decks) ? p.decks : [],
      materials: Array.isArray(p.materials) ? p.materials : [],
      tasks: Array.isArray(p.tasks) ? p.tasks : [],
      journal: Array.isArray(p.journal) ? p.journal : [],
      goals_items: Array.isArray(p.goals_items) ? p.goals_items : [],
      exam_targets: Array.isArray(p.exam_targets) ? p.exam_targets : [],
      attendance_records: Array.isArray(p.attendance_records) ? p.attendance_records : [],
      planner_blocks: Array.isArray(p.planner_blocks) ? p.planner_blocks : [],
      remote_commands: Array.isArray(p.remote_commands) ? p.remote_commands : [],
      workspace: p.workspace && typeof p.workspace === 'object' ? { goals: [], rev: 1, ...p.workspace } : { goals: [], rev: 1 },
      rollback_stack: Array.isArray(p.rollback_stack) ? p.rollback_stack : [],
      updated_at: p.updated_at || empty.updated_at,
    };
  } catch {
    return empty;
  }
}

function summarizeStore(store: StudyStore, limit = 25) {
  const bySource: Record<string, { sessions: number; minutes: number }> = {};
  const bySubject: Record<string, { sessions: number; minutes: number; attempted: number; solved: number }> = {};
  let totalMinutes = 0;
  let totalAttempted = 0;
  let totalSolved = 0;
  const nowMs = Date.now();
  const dueReviews: Array<{ id: string; kind: 'session' | 'flashcard'; subject: string; topic: string; next_review_at: string }> = [];

  for (const e of store.entries) {
    const mins = Math.max(0, Number(e.duration_min) || 0);
    const att = Math.max(0, Number(e.problems_attempted) || 0);
    const sol = Math.min(att, Math.max(0, Number(e.problems_solved) || 0));
    totalMinutes += mins;
    totalAttempted += att;
    totalSolved += sol;

    const src = (e.source_ai || 'other').toLowerCase();
    if (!bySource[src]) bySource[src] = { sessions: 0, minutes: 0 };
    bySource[src].sessions += 1;
    bySource[src].minutes += mins;

    const subj = (e.subject || 'General').trim();
    if (!bySubject[subj]) bySubject[subj] = { sessions: 0, minutes: 0, attempted: 0, solved: 0 };
    bySubject[subj].sessions += 1;
    bySubject[subj].minutes += mins;
    bySubject[subj].attempted += att;
    bySubject[subj].solved += sol;

    if (e.next_review_at && Date.parse(e.next_review_at) <= nowMs + 86400000) {
      dueReviews.push({ id: e.id, kind: 'session', subject: e.subject, topic: e.topic, next_review_at: e.next_review_at });
    }
  }

  let totalCards = 0;
  for (const d of store.decks) {
    totalCards += d.cards.length;
    for (const c of d.cards) {
      if (c.next_review_at && Date.parse(c.next_review_at) <= nowMs + 86400000) {
        dueReviews.push({ id: c.id, kind: 'flashcard', subject: d.subject, topic: `${d.title}: ${c.front.slice(0, 60)}`, next_review_at: c.next_review_at });
      }
    }
  }

  return {
    total_sessions: store.entries.length,
    total_minutes: totalMinutes,
    total_problems_attempted: totalAttempted,
    total_problems_solved: totalSolved,
    accuracy_pct: totalAttempted > 0 ? Math.round((totalSolved / totalAttempted) * 100) : null,
    total_decks: store.decks.length,
    total_flashcards: totalCards,
    total_materials: store.materials.length,
    open_tasks_count: store.tasks.filter((t) => !t.completed).length,
    by_source: bySource,
    by_subject: bySubject,
    due_reviews: dueReviews.slice(0, 25),
    open_weak_spots: store.weak_spots.filter((w) => !w.mastered),
    mastered_count: store.weak_spots.filter((w) => w.mastered).length,
    decks: store.decks.slice(0, 30),
    materials: store.materials.slice(0, 40),
    tasks: store.tasks.slice(0, 60),
    journal: store.journal.slice(0, 40),
    goals_items: store.goals_items.slice(0, 50),
    exam_targets: store.exam_targets.slice(0, 20),
    attendance_records: store.attendance_records.slice(0, 120),
    planner_blocks: store.planner_blocks.slice(0, 60),
    remote_commands: store.remote_commands.slice(-10),
    workspace: store.workspace,
    rollback_count: store.rollback_stack.length,
    recent_entries: store.entries.slice(0, Math.min(60, Math.max(1, limit))),
    updated_at: store.updated_at,
  };
}

function jsonRpcOk(id: unknown, result: unknown) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: id ?? null, result }), { status: 200, headers: CORS });
}

function jsonRpcErr(id: unknown, code: number, message: string, httpStatus = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }), {
    status: httpStatus,
    headers: extraHeaders ? { ...CORS, ...extraHeaders } : CORS,
  });
}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204, headers: CORS });

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const token = extractToken(request);
  const itemId = (url.searchParams.get('id') || '').trim();
  const kind = (url.searchParams.get('kind') || 'entry').trim();
  if (!itemId && !url.searchParams.has('id')) {
    return new Response(JSON.stringify({ ok: false, error: 'Session termination via DELETE is not supported; use Streamable HTTP POST.' }), {
      status: 405,
      headers: { ...CORS, Allow: 'POST, OPTIONS' },
    });
  }
  if (!token || token.length < 16 || !itemId) {
    return new Response(JSON.stringify({ ok: false, error: 'Valid token and id required.' }), { status: 400, headers: CORS });
  }
  const kvKey = `mcp_study_${await sha256Hex(token)}`;
  const store = await loadStore(env.SAVANTIX_SYNC_KV, kvKey);
  if (kind === 'deck') store.decks = store.decks.filter((x) => x.id !== itemId);
  else if (kind === 'material') store.materials = store.materials.filter((x) => x.id !== itemId);
  else if (kind === 'task') store.tasks = store.tasks.filter((x) => x.id !== itemId);
  else if (kind === 'journal') store.journal = store.journal.filter((x) => x.id !== itemId);
  else if (kind === 'goal') store.goals_items = store.goals_items.filter((x) => x.id !== itemId);
  else if (kind === 'exam') store.exam_targets = store.exam_targets.filter((x) => x.id !== itemId);
  else if (kind === 'planner') store.planner_blocks = store.planner_blocks.filter((x) => x.id !== itemId);
  else store.entries = store.entries.filter((x) => x.id !== itemId);
  store.updated_at = new Date().toISOString();
  await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: CORS });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const rawAction = url.searchParams.get('action');
  const accept = (request.headers.get('Accept') || '').toLowerCase();
  if (!rawAction && accept.includes('text/event-stream')) {
    return new Response(JSON.stringify({ ok: false, error: 'SSE streaming on GET is not supported; use Streamable HTTP POST.' }), {
      status: 405,
      headers: { ...CORS, Allow: 'POST, OPTIONS' },
    });
  }
  const action = rawAction || 'health';
  const token = extractToken(request);

  if (action === 'account_token') {
    const verified = await verifyFirebaseIdToken(request);
    if (!verified) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized: verified Firebase sign-in required.' }), { status: 401, headers: CORS });
    }
    const acctKey = `mcp_acct_${await sha256Hex(verified.email)}`;
    const savedToken = await env.SAVANTIX_SYNC_KV.get(acctKey);
    return new Response(JSON.stringify({ ok: true, token: savedToken || null }), { status: 200, headers: CORS });
  }

  if (action === 'sitemap') {
    return new Response(JSON.stringify({ ok: true, sitemap: SAVANTIX_SITEMAP }), { status: 200, headers: CORS });
  }

  if (action === 'feed') {
    if (!token || token.length < 16) {
      return new Response(JSON.stringify({ ok: false, error: 'Valid private MCP token (>=16 chars) required.' }), {
        status: 401,
        headers: CORS,
      });
    }
    const kvKey = `mcp_study_${await sha256Hex(token)}`;
    const store = await loadStore(env.SAVANTIX_SYNC_KV, kvKey);
    return new Response(JSON.stringify({ ok: true, ...summarizeStore(store, 35) }), { status: 200, headers: CORS });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      server: 'savantix-cross-ai-study-mcp',
      version: '4.0.0',
      protocol: 'MCP Streamable HTTP (JSON-RPC 2.0)',
      capabilities: [
        'sitemap_and_hidden_features',
        'remote_ui_actions',
        'live_ui_customization',
        'flashcards',
        'study_materials',
        'tasks',
        'journal',
        'goals_and_exam_countdowns',
        'attendance_and_planner',
        'workspace_control_with_rollback',
        'precision_telemetry',
      ],
      tools: MCP_TOOLS.map((t) => t.name),
    }),
    { status: 200, headers: CORS }
  );
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonRpcErr(null, -32700, 'Invalid JSON body', 400);
  }
  if (hasForbiddenKeys(body)) {
    return jsonRpcErr(null, -32602, 'Rejected forbidden prototype-pollution key', 400);
  }

  if (url.searchParams.get('action') === 'account_token') {
    const verified = await verifyFirebaseIdToken(request);
    if (!verified) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized: verified Firebase sign-in required.' }), { status: 401, headers: CORS });
    }
    const newToken = String(body?.token || '').trim();
    if (!newToken || newToken.length < 16) {
      return new Response(JSON.stringify({ ok: false, error: 'Valid token (>=16 chars) required.' }), { status: 400, headers: CORS });
    }
    const acctKey = `mcp_acct_${await sha256Hex(verified.email)}`;
    await env.SAVANTIX_SYNC_KV.put(acctKey, newToken);
    return new Response(JSON.stringify({ ok: true, synced: true }), { status: 200, headers: CORS });
  }

  const { id, method, params } = body || {};

  if (method === 'initialize') {
    return jsonRpcOk(id, {
      protocolVersion: '2025-03-26',
      capabilities: { tools: {}, resources: {} },
      serverInfo: { name: 'Savantix Full-Site Omnipotent MCP', version: '4.1.0' },
    });
  }
  if (method === 'notifications/initialized' || method === 'ping') return jsonRpcOk(id, {});
  if (method === 'tools/list') return jsonRpcOk(id, { tools: MCP_TOOLS });
  if (method === 'resources/list') return jsonRpcOk(id, { resources: MCP_UI_RESOURCES });
  if (method === 'resources/read') {
    const uri = String(params?.uri || '').trim();
    if (uri === 'ui://savantix/dashboard') {
      return jsonRpcOk(id, {
        contents: [{ uri, mimeType: 'text/html;profile=mcp-app', text: renderDashboardMcpAppHtml() }],
      });
    }
    if (uri === 'ui://savantix/flashcards') {
      return jsonRpcOk(id, {
        contents: [{ uri, mimeType: 'text/html;profile=mcp-app', text: renderFlashcardsMcpAppHtml() }],
      });
    }
    return jsonRpcErr(id, -32602, `Unknown resource URI: ${uri}`);
  }
  if (method !== 'tools/call') return jsonRpcErr(id, -32601, `Method not found: ${String(method)}`);

  const token = extractToken(request);
  if (!token || token.length < 16) {
    return jsonRpcErr(
      id,
      -32001,
      'Unauthorized: provide your private Savantix MCP token via Authorization: Bearer <token> or ?token=<token>.',
      401,
      { 'WWW-Authenticate': `Bearer resource_metadata="${url.origin}/.well-known/oauth-protected-resource", scope="mcp"` }
    );
  }

  const kvKey = `mcp_study_${await sha256Hex(token)}`;
  const toolName = String(params?.name || '');
  const args = (params?.arguments && typeof params.arguments === 'object') ? params.arguments : {};
  const store = await loadStore(env.SAVANTIX_SYNC_KV, kvKey);
  const nowIso = new Date().toISOString();

  // SITEMAP & HIDDEN FEATURES DISCOVERY
  if (toolName === 'savantix_get_sitemap_and_features') {
    return jsonRpcOk(id, {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              sitemap: SAVANTIX_SITEMAP,
              available_tools: MCP_TOOLS.map((t) => t.name),
              live_counts: {
                study_sessions: store.entries.length,
                flashcard_decks: store.decks.length,
                study_materials: store.materials.length,
                tasks: store.tasks.length,
                journal_entries: store.journal.length,
                goals: store.goals_items.length,
                exam_countdowns: store.exam_targets.length,
                attendance_records: store.attendance_records.length,
                planner_blocks: store.planner_blocks.length,
                open_weak_spots: store.weak_spots.filter((w) => !w.mastered).length,
                workspace_rev: store.workspace.rev,
                rollback_revisions: store.rollback_stack.length,
              },
            },
            null,
            2
          ),
        },
      ],
    });
  }

  // REMOTE LIVE BROWSER UI ACTION
  if (toolName === 'savantix_trigger_action') {
    const act = String(args.action || '');
    const allowedActs = new Set(['navigate', 'open_microlog', 'open_aigateway', 'open_customizer', 'toggle_theme', 'force_sync']);
    if (!allowedActs.has(act)) return jsonRpcErr(id, -32602, `Invalid remote action: ${act}`);
    const tab = act === 'navigate' && typeof args.tab === 'string' && ALLOWED_TABS.has(args.tab) ? args.tab : undefined;
    if (act === 'navigate' && !tab) return jsonRpcErr(id, -32602, 'Valid tab is required for action=navigate');
    const cmd: RemoteCommand = {
      id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      action: act as RemoteCommand['action'],
      tab,
      created_at: nowIso,
    };
    store.remote_commands.push(cmd);
    if (store.remote_commands.length > 20) store.remote_commands = store.remote_commands.slice(-20);
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, queued_command: cmd }) }] });
  }

  // CUSTOMIZE LIVE WEBSITE APPEARANCE
  if (toolName === 'savantix_customize_ui') {
    const act = String(args.action || 'get');
    if (act === 'get') {
      return jsonRpcOk(id, {
        content: [{ type: 'text', text: JSON.stringify({ appearance: store.workspace.appearance || {}, rev: store.workspace.rev, rollback_count: store.rollback_stack.length }, null, 2) }],
      });
    }
    if (act === 'rollback') {
      const prev = store.rollback_stack.pop();
      if (!prev) return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'No previous revision to roll back to.' }) }] });
      const nextRev = (store.workspace.rev || 1) + 1;
      store.workspace = { ...prev.workspace, rev: nextRev };
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, rolled_back_to_rev: prev.rev, new_rev: nextRev, appearance: store.workspace.appearance || {} }) }] });
    }
    pushRollbackSnapshot(store, nowIso, String(args.note || (act === 'reset' ? 'Reset UI to default' : 'LLM UI customization')));
    if (act === 'reset') delete store.workspace.appearance;
    else store.workspace.appearance = sanitizeAppearancePatch(store.workspace.appearance, args);
    store.workspace.rev = (store.workspace.rev || 1) + 1;
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, rev: store.workspace.rev, appearance: store.workspace.appearance || {}, rollback_available: true }, null, 2) }],
    });
  }

  // MANAGE JOURNAL (/journal)
  if (toolName === 'savantix_manage_journal') {
    const act = String(args.action || 'list');
    if (act === 'list') return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ journal: store.journal }, null, 2) }] });
    if (act === 'delete') {
      const eid = String(args.entry_id || '');
      store.journal = store.journal.filter((j) => j.id !== eid);
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted: eid }) }] });
    }
    const dateStr = String(args.date || nowIso.slice(0, 10)).slice(0, 10);
    const item: JournalItem = {
      id: `jrn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: String(args.title || `Reflection · ${dateStr}`).trim().slice(0, 140),
      date: dateStr,
      mood: Math.min(5, Math.max(1, Number(args.mood) || 4)),
      wins: String(args.wins || '').trim().slice(0, 600),
      struggles: String(args.struggles || '').trim().slice(0, 600),
      content: String(args.content || '').trim().slice(0, 4000),
      source_ai: String(args.source_ai || 'gemini').toLowerCase().slice(0, 32),
      created_at: nowIso,
    };
    store.journal.unshift(item);
    if (store.journal.length > 100) store.journal = store.journal.slice(0, 100);
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, journal_entry: item }) }] });
  }

  // MANAGE GOALS & EXAM COUNTDOWNS (/goals + ExamCountdown)
  if (toolName === 'savantix_manage_goals_and_exams') {
    const act = String(args.action || 'list');
    if (act === 'list') {
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ goals: store.goals_items, exam_countdowns: store.exam_targets }, null, 2) }] });
    }
    if (act === 'add_goal') {
      const title = String(args.title || '').trim().slice(0, 160);
      if (!title) return jsonRpcErr(id, -32602, 'title is required for add_goal');
      const cat = (['Physics', 'Math', 'Chemistry', 'Mock Tests', 'General'].includes(String(args.category)) ? String(args.category) : 'General') as GoalItem['category'];
      const prio = (['Urgent', 'High', 'Medium', 'Low'].includes(String(args.priority)) ? String(args.priority) : 'Medium') as GoalItem['priority'];
      const g: GoalItem = {
        id: `gl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        description: String(args.description || '').trim().slice(0, 500),
        category: cat,
        priority: prio,
        targetDate: args.targetDate ? String(args.targetDate).slice(0, 10) : undefined,
        completed: false,
        source_ai: String(args.source_ai || 'gemini').toLowerCase().slice(0, 32),
        created_at: nowIso,
      };
      store.goals_items.unshift(g);
      if (store.goals_items.length > 80) store.goals_items = store.goals_items.slice(0, 80);
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, goal: g }) }] });
    }
    if (act === 'complete_goal') {
      const found = store.goals_items.find((g) => g.id === String(args.id || ''));
      if (!found) return jsonRpcErr(id, -32602, 'Goal id not found');
      found.completed = true;
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, goal: found }) }] });
    }
    if (act === 'delete_goal') {
      store.goals_items = store.goals_items.filter((g) => g.id !== String(args.id || ''));
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted: args.id }) }] });
    }
    if (act === 'set_exam_countdown') {
      const name = String(args.title || '').trim().slice(0, 100);
      const targetDate = String(args.targetDate || '').trim().slice(0, 10);
      if (!name || !targetDate) return jsonRpcErr(id, -32602, 'title and targetDate (YYYY-MM-DD) required for set_exam_countdown');
      const cat = (['Physics', 'Math', 'Chemistry', 'General'].includes(String(args.category)) ? String(args.category) : 'General') as ExamTargetItem['category'];
      const existing = store.exam_targets.find((e) => e.name.toLowerCase() === name.toLowerCase() || (args.id && e.id === String(args.id)));
      let item: ExamTargetItem;
      if (existing) {
        existing.targetDate = targetDate;
        if (args.targetHours != null) existing.targetHours = Math.max(1, Number(args.targetHours));
        if (args.completedHours != null) existing.completedHours = Math.max(0, Number(args.completedHours));
        existing.category = cat;
        item = existing;
      } else {
        item = {
          id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          targetDate,
          targetHours: Math.max(1, Number(args.targetHours) || 200),
          completedHours: Math.max(0, Number(args.completedHours) || 0),
          category: cat,
        };
        store.exam_targets.unshift(item);
        if (store.exam_targets.length > 20) store.exam_targets = store.exam_targets.slice(0, 20);
      }
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, exam_countdown: item }) }] });
    }
    if (act === 'delete_exam_countdown') {
      store.exam_targets = store.exam_targets.filter((e) => e.id !== String(args.id || ''));
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted: args.id }) }] });
    }
    return jsonRpcErr(id, -32602, `Invalid action: ${act}`);
  }

  // MANAGE ATTENDANCE & STUDY PLANNER (/attendance + /planner)
  if (toolName === 'savantix_manage_attendance_and_planner') {
    const act = String(args.action || 'list_planner');
    if (act === 'list_attendance') {
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ attendance_records: store.attendance_records }, null, 2) }] });
    }
    if (act === 'mark_attendance') {
      const dateStr = String(args.date || nowIso.slice(0, 10)).slice(0, 10);
      const subject = String(args.subject || 'School Day').trim().slice(0, 60);
      const st = (['present', 'absent', 'holiday'].includes(String(args.status)) ? String(args.status) : 'present') as AttendanceRecordItem['status'];
      const existing = store.attendance_records.find((r) => r.date === dateStr && r.subject.toLowerCase() === subject.toLowerCase());
      let rec: AttendanceRecordItem;
      if (existing) {
        existing.status = st;
        if (args.note) existing.note = String(args.note).slice(0, 200);
        rec = existing;
      } else {
        rec = {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date: dateStr,
          subject,
          status: st,
          note: args.note ? String(args.note).slice(0, 200) : undefined,
          created_at: nowIso,
        };
        store.attendance_records.unshift(rec);
        if (store.attendance_records.length > 200) store.attendance_records = store.attendance_records.slice(0, 200);
      }
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, attendance: rec }) }] });
    }
    if (act === 'list_planner') {
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ planner_blocks: store.planner_blocks }, null, 2) }] });
    }
    if (act === 'add_planner_block') {
      const title = String(args.title || '').trim().slice(0, 160);
      if (!title) return jsonRpcErr(id, -32602, 'title is required for add_planner_block');
      const blk: PlannerBlockItem = {
        id: `pln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        subject: String(args.subject || 'General').trim().slice(0, 60),
        date: String(args.date || nowIso.slice(0, 10)).slice(0, 10),
        start_time: args.start_time ? String(args.start_time).slice(0, 16) : undefined,
        duration_min: Math.min(240, Math.max(10, Number(args.duration_min) || 45)),
        completed: false,
        priority: (['high', 'medium', 'low'].includes(String(args.priority)) ? String(args.priority) : 'medium') as PlannerBlockItem['priority'],
        created_at: nowIso,
      };
      store.planner_blocks.unshift(blk);
      if (store.planner_blocks.length > 100) store.planner_blocks = store.planner_blocks.slice(0, 100);
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, planner_block: blk }) }] });
    }
    if (act === 'complete_planner_block') {
      const found = store.planner_blocks.find((b) => b.id === String(args.id || ''));
      if (!found) return jsonRpcErr(id, -32602, 'planner block id not found');
      found.completed = true;
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, planner_block: found }) }] });
    }
    if (act === 'delete_planner_block') {
      store.planner_blocks = store.planner_blocks.filter((b) => b.id !== String(args.id || ''));
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted: args.id }) }] });
    }
    return jsonRpcErr(id, -32602, `Invalid action: ${act}`);
  }

  // CREATE / APPEND FLASHCARD DECK
  if (toolName === 'savantix_create_flashcard_deck') {
    const title = String(args.title || 'Untitled Deck').trim().slice(0, 120);
    const subject = String(args.subject || 'General').trim().slice(0, 60);
    const examTrack = String(args.exam_track || 'General').trim().slice(0, 60);
    const srcAi = String(args.source_ai || 'gemini').toLowerCase().slice(0, 32);
    const rawCards = Array.isArray(args.cards) ? args.cards.slice(0, 40) : [];
    const newCards: Flashcard[] = rawCards
      .filter((c: any) => c && c.front && c.back)
      .map((c: any) => ({
        id: `fc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        front: String(c.front).trim().slice(0, 500),
        back: String(c.back).trim().slice(0, 900),
        hint: c.hint ? String(c.hint).trim().slice(0, 240) : undefined,
        formula: c.formula ? String(c.formula).trim().slice(0, 240) : undefined,
        recall_state: 'new',
        interval_days: 1,
        next_review_at: nowIso,
        reviews: 0,
      }));
    if (!newCards.length) return jsonRpcErr(id, -32602, 'Provide at least 1 card with front and back.');

    const existing = store.decks.find((d) => d.title.toLowerCase() === title.toLowerCase());
    let deck: FlashcardDeck;
    if (existing) {
      existing.cards.push(...newCards);
      existing.updated_at = nowIso;
      deck = existing;
    } else {
      deck = {
        id: `dk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        subject,
        exam_track: examTrack,
        source_ai: srcAi,
        cards: newCards,
        created_at: nowIso,
        updated_at: nowIso,
      };
      store.decks.unshift(deck);
      if (store.decks.length > 40) store.decks = store.decks.slice(0, 40);
    }
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, deck_id: deck.id, title: deck.title, cards_added: newCards.length, total_cards: deck.cards.length }, null, 2) }],
    });
  }

  // GRADE FLASHCARD
  if (toolName === 'savantix_grade_flashcard') {
    const deck = store.decks.find((d) => d.id === String(args.deck_id || ''));
    const card = deck?.cards.find((c) => c.id === String(args.card_id || ''));
    if (!deck || !card) return jsonRpcErr(id, -32602, 'Deck or card not found.');
    const st = String(args.recall_state || 'shaky') as 'solid' | 'shaky' | 'blank';
    card.recall_state = st;
    card.reviews = (card.reviews || 0) + 1;
    card.interval_days = st === 'blank' ? 1 : st === 'shaky' ? Math.max(1, Math.round(card.interval_days * 1.2)) : Math.min(30, Math.max(3, Math.round(card.interval_days * 2.2)));
    card.next_review_at = new Date(Date.now() + card.interval_days * 86400000).toISOString();
    deck.updated_at = nowIso;
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, card }) }] });
  }

  // SAVE STUDY MATERIAL
  if (toolName === 'savantix_save_study_material') {
    const title = String(args.title || 'Untitled Material').trim().slice(0, 140);
    const subject = String(args.subject || 'General').trim().slice(0, 60);
    const kind = (['formula_sheet', 'derivation', 'concept_note', 'cheat_sheet', 'problem_set'].includes(String(args.kind))
      ? String(args.kind)
      : 'concept_note') as StudyMaterial['kind'];
    const content = String(args.content_markdown || '').trim().slice(0, 12000);
    if (!content) return jsonRpcErr(id, -32602, 'content_markdown is required.');

    const existing = store.materials.find((m) => m.title.toLowerCase() === title.toLowerCase());
    let mat: StudyMaterial;
    if (existing) {
      existing.content_markdown = content;
      existing.kind = kind;
      existing.subject = subject;
      existing.tags = cleanStrList(args.tags, 8, 40);
      existing.updated_at = nowIso;
      mat = existing;
    } else {
      mat = {
        id: `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        subject,
        kind,
        source_ai: String(args.source_ai || 'gemini').toLowerCase().slice(0, 32),
        content_markdown: content,
        tags: cleanStrList(args.tags, 8, 40),
        created_at: nowIso,
        updated_at: nowIso,
      };
      store.materials.unshift(mat);
      if (store.materials.length > 50) store.materials = store.materials.slice(0, 50);
    }
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, material_id: mat.id, title: mat.title, kind: mat.kind }) }] });
  }

  // MANAGE TASKS
  if (toolName === 'savantix_manage_tasks') {
    const act = String(args.action || 'list');
    if (act === 'list') return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ tasks: store.tasks }, null, 2) }] });
    if (act === 'add') {
      const title = String(args.title || '').trim().slice(0, 180);
      if (!title) return jsonRpcErr(id, -32602, 'title is required for action=add');
      const t: WorkspaceTask = {
        id: `tsk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        subject: String(args.subject || 'General').trim().slice(0, 60),
        due_date: args.due_date ? String(args.due_date).trim().slice(0, 20) : undefined,
        scheduled_slot: args.scheduled_slot ? String(args.scheduled_slot).trim().slice(0, 40) : undefined,
        duration_min: Math.min(240, Math.max(5, Number(args.duration_min) || 25)),
        mode: (['retrieval', 'problem_solving', 'revision', 'lecture', 'general'].includes(String(args.mode)) ? String(args.mode) : 'retrieval') as WorkspaceTask['mode'],
        completed: false,
        source_ai: String(args.source_ai || 'gemini').toLowerCase().slice(0, 32),
        created_at: nowIso,
      };
      store.tasks.unshift(t);
      if (store.tasks.length > 100) store.tasks = store.tasks.slice(0, 100);
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, task: t }) }] });
    }
    const tid = String(args.task_id || '');
    if (act === 'complete' || act === 'uncomplete') {
      const found = store.tasks.find((t) => t.id === tid);
      if (!found) return jsonRpcErr(id, -32602, 'task_id not found');
      found.completed = act === 'complete';
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, task: found }) }] });
    }
    if (act === 'delete') {
      store.tasks = store.tasks.filter((t) => t.id !== tid);
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted: tid }) }] });
    }
    return jsonRpcErr(id, -32602, `Invalid task action: ${act}`);
  }

  // MANAGE WORKSPACE
  if (toolName === 'savantix_manage_workspace') {
    const act = String(args.action || 'get');
    if (act === 'get') {
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ workspace: store.workspace, rollback_count: store.rollback_stack.length }, null, 2) }] });
    }
    if (act === 'rollback') {
      const prev = store.rollback_stack.pop();
      if (!prev) return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'No previous revision to roll back to.' }) }] });
      const nextRev = (store.workspace.rev || 1) + 1;
      store.workspace = { ...prev.workspace, rev: nextRev };
      store.updated_at = nowIso;
      await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
      return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, rolled_back_to_rev: prev.rev, new_rev: nextRev, workspace: store.workspace }) }] });
    }
    pushRollbackSnapshot(store, nowIso, String(args.note || 'LLM workspace update'));
    if (typeof args.exam_target === 'string') store.workspace.exam_target = args.exam_target.trim().slice(0, 100);
    if (typeof args.exam_date === 'string') store.workspace.exam_date = args.exam_date.trim().slice(0, 20);
    if (args.school_days_per_week === 5 || args.school_days_per_week === 6) store.workspace.school_days_per_week = args.school_days_per_week;
    if (typeof args.focus_banner === 'string') store.workspace.focus_banner = args.focus_banner.trim().slice(0, 200);
    if (Array.isArray(args.goals)) store.workspace.goals = cleanStrList(args.goals, 10, 140);
    if (args.appearance && typeof args.appearance === 'object') {
      store.workspace.appearance = sanitizeAppearancePatch(store.workspace.appearance, args.appearance);
    }
    store.workspace.rev = (store.workspace.rev || 1) + 1;
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, workspace: store.workspace, rollback_available: true }) }] });
  }

  // LOG HIGH-PRECISION STUDY SESSION
  if (toolName === 'savantix_log_study_session') {
    const confidence = Math.min(5, Math.max(1, Number(args.confidence) || 3));
    const attempted = Math.max(0, Math.min(500, Number(args.problems_attempted) || 0));
    const solved = Math.max(0, Math.min(attempted, Number(args.problems_solved) || 0));
    const defaultDays = confidence <= 2 ? 1 : confidence === 3 ? 3 : 7;
    const reviewDays = Math.min(60, Math.max(1, Number(args.next_review_days) || defaultDays));
    const nextReviewIso = new Date(Date.now() + reviewDays * 86400000).toISOString();

    const entry: StudyEntry = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      source_ai: String(args.source_ai || 'gemini').toLowerCase().slice(0, 32),
      subject: String(args.subject || 'General').trim().slice(0, 80),
      topic: String(args.topic || 'Study Session').trim().slice(0, 140),
      subtopics: cleanStrList(args.subtopics, 10, 90),
      exam_track: String(args.exam_track || 'General').trim().slice(0, 60),
      activity_type: String(args.activity_type || 'concept_learning').toLowerCase().slice(0, 40),
      duration_min: Math.min(600, Math.max(1, Number(args.duration_min) || 25)),
      problems_attempted: attempted,
      problems_solved: solved,
      summary: String(args.summary || '').trim().slice(0, 800),
      formulas_or_takeaways: cleanStrList(args.formulas_or_takeaways, 8, 180),
      mistakes_made: cleanStrList(args.mistakes_made, 8, 180),
      weak_spots: cleanStrList(args.weak_spots, 10, 120),
      confidence,
      next_review_at: nextReviewIso,
      source_title: args.source_title ? String(args.source_title).trim().slice(0, 140) : undefined,
      source_url: args.source_url && /^https?:\/\//i.test(String(args.source_url)) ? String(args.source_url).trim().slice(0, 300) : undefined,
      created_at: nowIso,
    };

    store.entries.unshift(entry);
    if (store.entries.length > 300) store.entries = store.entries.slice(0, 300);

    for (const wsTopic of entry.weak_spots) {
      const exists = store.weak_spots.find((w) => !w.mastered && w.topic.toLowerCase() === wsTopic.toLowerCase());
      if (!exists) {
        store.weak_spots.unshift({ topic: wsTopic, subject: entry.subject, source_ai: entry.source_ai, mastered: false, added_at: nowIso });
      }
    }
    if (store.weak_spots.length > 150) store.weak_spots = store.weak_spots.slice(0, 150);
    store.updated_at = nowIso;

    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, logged: entry, total_sessions: store.entries.length }, null, 2) }] });
  }

  if (toolName === 'savantix_get_study_summary') {
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify(summarizeStore(store, Number(args.limit) || 20), null, 2) }] });
  }

  if (toolName === 'savantix_get_weak_spots') {
    const open = store.weak_spots.filter((w) => !w.mastered);
    const recentMistakes = store.entries.flatMap((e) => (e.mistakes_made || []).map((m) => ({ subject: e.subject, topic: e.topic, mistake: m }))).slice(0, 15);
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ open_weak_spots: open, recent_mistakes: recentMistakes }, null, 2) }] });
  }

  if (toolName === 'savantix_get_due_reviews') {
    const summary = summarizeStore(store, 50);
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ due_reviews: summary.due_reviews }, null, 2) }] });
  }

  if (toolName === 'savantix_mark_mastered') {
    const target = String(args.topic || '').trim().toLowerCase();
    let updated = 0;
    for (const w of store.weak_spots) {
      if (!w.mastered && w.topic.toLowerCase().includes(target) && target.length > 0) {
        w.mastered = true;
        w.mastered_at = nowIso;
        updated += 1;
      }
    }
    store.updated_at = nowIso;
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, marked_mastered: updated }) }] });
  }

  return jsonRpcErr(id, -32602, `Unknown tool: ${toolName}`);
};
