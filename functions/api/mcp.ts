// Cloudflare Pages Function: /api/mcp
// Dedicated, privacy-first, multi-tenant Savantix Cross-AI Study MCP Server (Streamable HTTP JSON-RPC 2.0)
// Completely separate from Unified DualPlane Hub. Zero API keys, per-user SHA-256 isolated Edge KV storage.

interface Env {
  SAVANTIX_SYNC_KV: KVNamespace;
}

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
  mastered_at?: string;
}

interface StudyStore {
  entries: StudyEntry[];
  weak_spots: WeakSpot[];
  updated_at: string;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id',
  'Content-Type': 'application/json; charset=utf-8',
};

const MCP_TOOLS = [
  {
    name: 'savantix_log_study_session',
    description:
      'Log a study session or scheduled study digest from Gemini, ChatGPT, Claude, YouTube, or Google AI Mode into the user\'s private Savantix account.',
    inputSchema: {
      type: 'object',
      properties: {
        source_ai: {
          type: 'string',
          enum: ['gemini', 'chatgpt', 'claude', 'youtube', 'google_ai_mode', 'other'],
          description: 'Which AI or platform the user studied on',
        },
        subject: { type: 'string', description: 'Subject name (e.g., Physics, Biology, Math, CS)' },
        topic: { type: 'string', description: 'Specific chapter or topic studied' },
        duration_min: { type: 'number', description: 'Estimated study duration in minutes (default 25)' },
        summary: { type: 'string', description: 'Concise summary of concepts covered or problems solved' },
        weak_spots: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of concepts the user struggled with',
        },
        confidence: { type: 'number', description: '1 (low) to 5 (mastered)' },
      },
      required: ['source_ai', 'subject', 'topic', 'summary'],
    },
  },
  {
    name: 'savantix_get_study_summary',
    description:
      'Retrieve the user\'s unified Cross-AI study telemetry across Gemini, ChatGPT, Claude, YouTube, and Google AI Mode (total minutes, per-AI split, subject breakdown, unresolved weak spots, and recent logs).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of recent study logs to include (default 15)' },
      },
    },
  },
  {
    name: 'savantix_get_weak_spots',
    description: 'List unresolved weak concepts across all connected AIs so you can quiz or review them with the user.',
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

function summarizeStore(store: StudyStore, limit = 15) {
  const bySource: Record<string, { sessions: number; minutes: number }> = {};
  const bySubject: Record<string, { sessions: number; minutes: number }> = {};
  let totalMinutes = 0;

  for (const e of store.entries) {
    const mins = Math.max(0, Number(e.duration_min) || 0);
    totalMinutes += mins;
    const src = (e.source_ai || 'other').toLowerCase();
    if (!bySource[src]) bySource[src] = { sessions: 0, minutes: 0 };
    bySource[src].sessions += 1;
    bySource[src].minutes += mins;

    const subj = (e.subject || 'General').trim();
    if (!bySubject[subj]) bySubject[subj] = { sessions: 0, minutes: 0 };
    bySubject[subj].sessions += 1;
    bySubject[subj].minutes += mins;
  }

  return {
    total_sessions: store.entries.length,
    total_minutes: totalMinutes,
    by_source: bySource,
    by_subject: bySubject,
    open_weak_spots: store.weak_spots.filter((w) => !w.mastered),
    mastered_count: store.weak_spots.filter((w) => w.mastered).length,
    recent_entries: store.entries.slice(0, Math.min(50, Math.max(1, limit))),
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
    return new Response(JSON.stringify({ ok: true, ...summarizeStore(store, 30) }), { status: 200, headers: CORS });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      server: 'savantix-cross-ai-study-mcp',
      version: '1.1.0',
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

  // Cloud-sync signed-in Savantix user's private MCP token across phone/tablet/PC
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
      serverInfo: { name: 'Savantix Cross-AI Study MCP', version: '1.1.0' },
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
    const entry: StudyEntry = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      source_ai: String(args.source_ai || 'gemini').toLowerCase().slice(0, 32),
      subject: String(args.subject || 'General').trim().slice(0, 80),
      topic: String(args.topic || 'Study Session').trim().slice(0, 140),
      duration_min: Math.min(600, Math.max(1, Number(args.duration_min) || 25)),
      summary: String(args.summary || '').trim().slice(0, 600),
      weak_spots: Array.isArray(args.weak_spots)
        ? args.weak_spots.map((x: unknown) => String(x).trim().slice(0, 120)).filter(Boolean).slice(0, 10)
        : [],
      confidence: Math.min(5, Math.max(1, Number(args.confidence) || 3)),
      created_at: new Date().toISOString(),
    };

    store.entries.unshift(entry);
    if (store.entries.length > 250) store.entries = store.entries.slice(0, 250);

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
    const summary = summarizeStore(store, Number(args.limit) || 15);
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] });
  }

  if (toolName === 'savantix_get_weak_spots') {
    const open = store.weak_spots.filter((w) => !w.mastered);
    return jsonRpcOk(id, { content: [{ type: 'text', text: JSON.stringify({ open_weak_spots: open }, null, 2) }] });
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
