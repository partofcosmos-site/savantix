// Cloudflare Pages Function: /api/mcp (v2.0 — High-Precision Cross-AI Study Telemetry)
// Dedicated, privacy-first, multi-tenant Savantix Cross-AI Study MCP Server (Streamable HTTP JSON-RPC 2.0)
// Backward-compatible with v1.x calls while supporting granular subtopics, exam tracks, accuracy, mistakes, formulas, and spaced repetition.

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

interface StudyStore {
  entries: StudyEntry[];
  weak_spots: WeakSpot[];
  updated_at: string;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id',
  'Content-Type': 'application/json; charset=utf-8',
};

const MCP_TOOLS = [
  {
    name: 'savantix_log_study_session',
    description:
      'Log a high-precision study session or scheduled digest from Gemini, ChatGPT, Claude, YouTube, or Google AI Mode into the user\'s private Savantix account, including subtopics, exam track, activity type, problem accuracy, exact mistakes, key formulas/takeaways, weak spots, and spaced-repetition review date.',
    inputSchema: {
      type: 'object',
      properties: {
        source_ai: {
          type: 'string',
          enum: ['gemini', 'chatgpt', 'claude', 'youtube', 'google_ai_mode', 'other'],
          description: 'Which AI or platform the user studied on',
        },
        subject: { type: 'string', description: 'Subject name (e.g., Physics, Biology, Chemistry, Math, CS)' },
        topic: { type: 'string', description: 'Specific chapter or core topic studied' },
        subtopics: {
          type: 'array',
          items: { type: 'string' },
          description: 'Exact sub-concepts or theorems covered (e.g., ["Parallel Axis Theorem", "Rolling Friction"])',
        },
        exam_track: {
          type: 'string',
          description: 'Target exam or track (e.g., JEE Advanced, IPhO, IBO, NEET, CBSE Class 12, CS Systems)',
        },
        activity_type: {
          type: 'string',
          enum: ['concept_learning', 'problem_solving', 'derivation', 'revision', 'mock_test', 'video_lecture', 'debugging'],
          description: 'Exact type of study activity performed',
        },
        duration_min: { type: 'number', description: 'Estimated study duration in minutes (default 25)' },
        problems_attempted: { type: 'number', description: 'Number of problems/questions attempted (0 if none)' },
        problems_solved: { type: 'number', description: 'Number of problems/questions solved correctly (0 if none)' },
        summary: { type: 'string', description: 'Precise technical summary of what was learned or derived' },
        formulas_or_takeaways: {
          type: 'array',
          items: { type: 'string' },
          description: 'Key equations, laws, or concrete insights captured (e.g., ["v = Vmax[S]/(Km+[S])"])',
        },
        mistakes_made: {
          type: 'array',
          items: { type: 'string' },
          description: 'Exact conceptual traps or calculation mistakes made during the session',
        },
        weak_spots: {
          type: 'array',
          items: { type: 'string' },
          description: 'Specific unresolved weak concepts to drill later',
        },
        confidence: { type: 'number', description: '1 (shaky) to 5 (exam-ready mastery)' },
        next_review_days: {
          type: 'number',
          description: 'Spaced-repetition interval in days (default: 1 if confidence<=2, 3 if 3, 7 if >=4)',
        },
        source_title: { type: 'string', description: 'Optional chat title or YouTube video title' },
        source_url: { type: 'string', description: 'Optional source URL (YouTube video, doc, or problem link)' },
      },
      required: ['source_ai', 'subject', 'topic', 'summary'],
    },
  },
  {
    name: 'savantix_get_study_summary',
    description:
      'Retrieve high-precision Cross-AI study telemetry: total minutes, problem-solving accuracy %, per-AI split, per-subject & per-exam-track split, activity mix, overdue spaced-repetition reviews, unresolved weak spots, and recent detailed sessions.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of recent study logs to include (default 20)' },
      },
    },
  },
  {
    name: 'savantix_get_weak_spots',
    description: 'List unresolved weak concepts and recent mistake patterns across all connected AIs so you can drill them with the user.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'savantix_get_due_reviews',
    description: 'Return study topics whose spaced-repetition review date is due today or overdue.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'savantix_mark_mastered',
    description: 'Mark a weak concept as mastered in the user\'s private Savantix study record.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Weak spot topic text to mark mastered' },
      },
      required: ['topic'],
    },
  },
];

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

function extractToken(request: Request): string {
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  const url = new URL(request.url);
  return (url.searchParams.get('token') || '').trim();
}

function cleanStrList(val: unknown, maxItems = 8, maxLen = 140): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => String(x || '').trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

async function loadStore(kv: KVNamespace, key: string): Promise<StudyStore> {
  const raw = await kv.get(key);
  if (!raw) return { entries: [], weak_spots: [], updated_at: new Date().toISOString() };
  try {
    const parsed = JSON.parse(raw) as StudyStore;
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      weak_spots: Array.isArray(parsed.weak_spots) ? parsed.weak_spots : [],
      updated_at: parsed.updated_at || new Date().toISOString(),
    };
  } catch {
    return { entries: [], weak_spots: [], updated_at: new Date().toISOString() };
  }
}

function summarizeStore(store: StudyStore, limit = 20) {
  const bySource: Record<string, { sessions: number; minutes: number }> = {};
  const bySubject: Record<string, { sessions: number; minutes: number; attempted: number; solved: number }> = {};
  const byActivity: Record<string, { sessions: number; minutes: number }> = {};
  let totalMinutes = 0;
  let totalAttempted = 0;
  let totalSolved = 0;
  const nowMs = Date.now();
  const dueReviews: Array<{ id: string; subject: string; topic: string; confidence: number; next_review_at: string }> = [];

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

    const act = (e.activity_type || 'concept_learning').toLowerCase();
    if (!byActivity[act]) byActivity[act] = { sessions: 0, minutes: 0 };
    byActivity[act].sessions += 1;
    byActivity[act].minutes += mins;

    if (e.next_review_at) {
      const dueMs = Date.parse(e.next_review_at);
      if (!Number.isNaN(dueMs) && dueMs <= nowMs + 86400000) {
        dueReviews.push({
          id: e.id,
          subject: e.subject,
          topic: e.topic,
          confidence: e.confidence || 3,
          next_review_at: e.next_review_at,
        });
      }
    }
  }

  return {
    total_sessions: store.entries.length,
    total_minutes: totalMinutes,
    total_problems_attempted: totalAttempted,
    total_problems_solved: totalSolved,
    accuracy_pct: totalAttempted > 0 ? Math.round((totalSolved / totalAttempted) * 100) : null,
    by_source: bySource,
    by_subject: bySubject,
    by_activity: byActivity,
    due_reviews: dueReviews.slice(0, 15),
    open_weak_spots: store.weak_spots.filter((w) => !w.mastered),
    mastered_count: store.weak_spots.filter((w) => w.mastered).length,
    recent_entries: store.entries.slice(0, Math.min(60, Math.max(1, limit))),
    updated_at: store.updated_at,
  };
}

function jsonRpcOk(id: unknown, result: unknown) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: id ?? null, result }), { status: 200, headers: CORS });
}

function jsonRpcErr(id: unknown, code: number, message: string, httpStatus = 200) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }), {
    status: httpStatus,
    headers: CORS,
  });
}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204, headers: CORS });

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const token = extractToken(request);
  const entryId = (url.searchParams.get('id') || '').trim();
  if (!token || token.length < 16 || !entryId) {
    return new Response(JSON.stringify({ ok: false, error: 'Valid token and entry id required.' }), { status: 400, headers: CORS });
  }
  const kvKey = `mcp_study_${await sha256Hex(token)}`;
  const store = await loadStore(env.SAVANTIX_SYNC_KV, kvKey);
  const before = store.entries.length;
  store.entries = store.entries.filter((e) => e.id !== entryId);
  store.updated_at = new Date().toISOString();
  await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
  return new Response(JSON.stringify({ ok: true, deleted: before - store.entries.length }), { status: 200, headers: CORS });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || 'health';
  const token = extractToken(request);

  if (action === 'account_token') {
    const accountId = (url.searchParams.get('account_id') || '').trim();
    if (!accountId || accountId.length < 6) {
      return new Response(JSON.stringify({ ok: false, error: 'Valid account_id required.' }), { status: 400, headers: CORS });
    }
    const acctKey = `mcp_acct_${await sha256Hex(accountId.toLowerCase())}`;
    const savedToken = await env.SAVANTIX_SYNC_KV.get(acctKey);
    return new Response(JSON.stringify({ ok: true, token: savedToken || null }), { status: 200, headers: CORS });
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
      version: '2.0.0',
      protocol: 'MCP Streamable HTTP (JSON-RPC 2.0)',
      auth: 'Per-user private Bearer token (Authorization: Bearer <token> or ?token=<token>)',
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

  if (url.searchParams.get('action') === 'account_token') {
    const accountId = String(body?.account_id || '').trim();
    const newToken = String(body?.token || '').trim();
    if (!accountId || accountId.length < 6 || !newToken || newToken.length < 16) {
      return new Response(JSON.stringify({ ok: false, error: 'Valid account_id and token (>=16 chars) required.' }), {
        status: 400,
        headers: CORS,
      });
    }
    const acctKey = `mcp_acct_${await sha256Hex(accountId.toLowerCase())}`;
    await env.SAVANTIX_SYNC_KV.put(acctKey, newToken);
    return new Response(JSON.stringify({ ok: true, synced: true }), { status: 200, headers: CORS });
  }

  const { id, method, params } = body || {};

  if (method === 'initialize') {
    return jsonRpcOk(id, {
      protocolVersion: '2025-03-26',
      capabilities: { tools: {} },
      serverInfo: { name: 'Savantix Cross-AI Study MCP', version: '2.0.0' },
    });
  }
  if (method === 'notifications/initialized' || method === 'ping') {
    return jsonRpcOk(id, {});
  }
  if (method === 'tools/list') {
    return jsonRpcOk(id, { tools: MCP_TOOLS });
  }

  if (method !== 'tools/call') {
    return jsonRpcErr(id, -32601, `Method not found: ${String(method)}`);
  }

  const token = extractToken(request);
  if (!token || token.length < 16) {
    return jsonRpcErr(id, -32001, 'Unauthorized: provide your private Savantix MCP token via Authorization: Bearer <token> or ?token=<token>.', 401);
  }

  const kvKey = `mcp_study_${await sha256Hex(token)}`;
  const toolName = String(params?.name || '');
  const args = (params?.arguments && typeof params.arguments === 'object') ? params.arguments : {};

  const store = await loadStore(env.SAVANTIX_SYNC_KV, kvKey);

  if (toolName === 'savantix_log_study_session') {
    const confidence = Math.min(5, Math.max(1, Number(args.confidence) || 3));
    const attempted = Math.max(0, Math.min(500, Number(args.problems_attempted) || 0));
    const solved = Math.max(0, Math.min(attempted, Number(args.problems_solved) || 0));
    const defaultDays = confidence <= 2 ? 1 : confidence === 3 ? 3 : 7;
    const reviewDays = Math.min(60, Math.max(1, Number(args.next_review_days) || defaultDays));
    const now = new Date();
    const nextReviewIso = new Date(now.getTime() + reviewDays * 86400000).toISOString();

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
      created_at: now.toISOString(),
    };

    store.entries.unshift(entry);
    if (store.entries.length > 300) store.entries = store.entries.slice(0, 300);

    for (const wsTopic of entry.weak_spots) {
      const exists = store.weak_spots.find((w) => !w.mastered && w.topic.toLowerCase() === wsTopic.toLowerCase());
      if (!exists) {
        store.weak_spots.unshift({
          topic: wsTopic,
          subject: entry.subject,
          source_ai: entry.source_ai,
          mastered: false,
          added_at: entry.created_at,
        });
      }
    }
    if (store.weak_spots.length > 150) store.weak_spots = store.weak_spots.slice(0, 150);
    store.updated_at = entry.created_at;

    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, logged: entry, total_sessions: store.entries.length }, null, 2),
        },
      ],
    });
  }

  if (toolName === 'savantix_get_study_summary') {
    const summary = summarizeStore(store, Number(args.limit) || 20);
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] });
  }

  if (toolName === 'savantix_get_weak_spots') {
    const open = store.weak_spots.filter((w) => !w.mastered);
    const recentMistakes = store.entries
      .flatMap((e) => (e.mistakes_made || []).map((m) => ({ subject: e.subject, topic: e.topic, mistake: m })))
      .slice(0, 15);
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
        w.mastered_at = new Date().toISOString();
        updated += 1;
      }
    }
    store.updated_at = new Date().toISOString();
    await env.SAVANTIX_SYNC_KV.put(kvKey, JSON.stringify(store));
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ ok: true, marked_mastered: updated }) }] });
  }

  return jsonRpcErr(id, -32602, `Unknown tool: ${toolName}`);
};
