// W3C / Chrome WebMCP (navigator.modelContext) Bridge for Savantix
// Exposes structured, user-authorized study tools directly to browser-side AI agents with zero server LLM API cost.

const TOKEN_STORAGE_KEY = 'savantix_private_mcp_token_v1';

function getOrCreateToken(): string {
  try {
    const existing = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (existing && existing.length >= 16) return existing;
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const fresh = 'sx_mcp_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(TOKEN_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return '';
  }
}

async function callSavantixMcpTool(name: string, args: Record<string, unknown> = {}) {
  const token = getOrCreateToken();
  const res = await fetch(`/api/mcp?token=${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'MCP error');
  const txt = data?.result?.content?.[0]?.text;
  try {
    return txt ? JSON.parse(txt) : data.result;
  } catch {
    return { text: txt || '' };
  }
}

export interface WebMCPStatus {
  nativeSupported: boolean;
  registeredTools: string[];
}

export function registerSavantixWebMCP(): WebMCPStatus {
  if (typeof window === 'undefined') {
    return { nativeSupported: false, registeredTools: [] };
  }

  const tools = [
    {
      name: 'savantix_log_study_session',
      description: 'Log a study session (subject, topic, duration, summary, weak spots) into the user\'s private Savantix study telemetry.',
      inputSchema: {
        type: 'object',
        properties: {
          source_ai: { type: 'string', enum: ['gemini', 'chatgpt', 'claude', 'youtube', 'google_ai_mode', 'other'] },
          subject: { type: 'string' },
          topic: { type: 'string' },
          duration_min: { type: 'number' },
          summary: { type: 'string' },
          weak_spots: { type: 'array', items: { type: 'string' } },
          confidence: { type: 'number' },
        },
        required: ['source_ai', 'subject', 'topic', 'summary'],
      },
      execute: (args: Record<string, unknown>) => callSavantixMcpTool('savantix_log_study_session', args),
    },
    {
      name: 'savantix_get_study_summary',
      description: 'Fetch the student\'s cross-AI study breakdown across Gemini, ChatGPT, Claude, YouTube, and Google AI Mode.',
      inputSchema: {
        type: 'object',
        properties: { limit: { type: 'number' } },
      },
      execute: (args: Record<string, unknown>) => callSavantixMcpTool('savantix_get_study_summary', args),
    },
    {
      name: 'savantix_get_weak_spots',
      description: 'List unresolved weak concepts logged across all connected AIs.',
      inputSchema: { type: 'object', properties: {} },
      execute: () => callSavantixMcpTool('savantix_get_weak_spots', {}),
    },
  ];

  const nav = navigator as any;
  const nativeSupported = Boolean(nav && nav.modelContext && typeof nav.modelContext.registerTool === 'function');
  const registeredTools: string[] = [];

  if (nativeSupported) {
    for (const tool of tools) {
      try {
        nav.modelContext.registerTool(tool);
        registeredTools.push(tool.name);
      } catch {
        // Already registered or browser flag restricted
      }
    }
  }

  // Always expose structured fallback registry for extensions & DevTools inspection
  (window as any).__savantixWebMCP = {
    protocol: 'W3C-WebMCP-2026',
    nativeSupported,
    tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })),
    invoke: (name: string, args: Record<string, unknown> = {}) => {
      const found = tools.find((t) => t.name === name);
      if (!found) throw new Error(`Unknown WebMCP tool: ${name}`);
      return found.execute(args);
    },
  };

  return { nativeSupported, registeredTools: tools.map((t) => t.name) };
}
