// W3C WebMCP (document.modelContext) Bridge for Savantix (Chrome 152+ compliant)
// Prefers document.modelContext, uses AbortController signal (no deprecated unregisterTool / provideContext),
// exposes explicit readOnlyHint/destructiveHint annotations, and guards idempotency via __savantixWebMCPController.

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

export interface WebMCPToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
  };
  execute: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface WebMCPStatus {
  nativeSupported: boolean;
  surface: 'document.modelContext' | 'navigator.modelContext' | 'fallback';
  registeredTools: string[];
  alreadyRegistered?: boolean;
}

function buildSavantixWebMCPTools(): WebMCPToolDefinition[] {
  return [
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
      annotations: { readOnlyHint: false, destructiveHint: false },
      execute: (args: Record<string, unknown>) => callSavantixMcpTool('savantix_log_study_session', args),
    },
    {
      name: 'savantix_get_study_summary',
      description: 'Fetch the student\'s cross-AI study breakdown across Gemini, ChatGPT, Claude, YouTube, and Google AI Mode.',
      inputSchema: {
        type: 'object',
        properties: { limit: { type: 'number' } },
      },
      annotations: { readOnlyHint: true, destructiveHint: false },
      execute: (args: Record<string, unknown>) => callSavantixMcpTool('savantix_get_study_summary', args),
    },
    {
      name: 'savantix_get_weak_spots',
      description: 'List unresolved weak concepts logged across all connected AIs.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true, destructiveHint: false },
      execute: () => callSavantixMcpTool('savantix_get_weak_spots', {}),
    },
    {
      name: 'savantix_get_due_reviews',
      description: 'Return all study topics and flashcards whose spaced-repetition review is due today or overdue.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true, destructiveHint: false },
      execute: () => callSavantixMcpTool('savantix_get_due_reviews', {}),
    },
    {
      name: 'savantix_create_flashcard_deck',
      description: 'Create or append to a spaced-repetition flashcard deck in Savantix with Solid/Shaky/Blank grading.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          subject: { type: 'string' },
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
      annotations: { readOnlyHint: false, destructiveHint: false },
      execute: (args: Record<string, unknown>) => callSavantixMcpTool('savantix_create_flashcard_deck', args),
    },
  ];
}

function resolveModelContext(): {
  context: { registerTool: (tool: Record<string, unknown>, options?: { signal?: AbortSignal }) => void } | null;
  surface: WebMCPStatus['surface'];
} {
  const doc = typeof document !== 'undefined' ? (document as any) : null;
  if (doc?.modelContext && typeof doc.modelContext.registerTool === 'function') {
    return { context: doc.modelContext, surface: 'document.modelContext' };
  }
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  if (nav?.modelContext && typeof nav.modelContext.registerTool === 'function') {
    return { context: nav.modelContext, surface: 'navigator.modelContext' };
  }
  return { context: null, surface: 'fallback' };
}

export function unregisterSavantixWebMCP(): void {
  if (typeof window === 'undefined') return;
  const win = window as any;
  if (win.__savantixWebMCPController && typeof win.__savantixWebMCPController.abort === 'function') {
    try {
      win.__savantixWebMCPController.abort();
    } catch {
      // ignore abort errors
    }
  }
  delete win.__savantixWebMCPController;
}

export function registerSavantixWebMCP(): WebMCPStatus {
  if (typeof window === 'undefined') {
    return { nativeSupported: false, surface: 'fallback', registeredTools: [] };
  }

  const win = window as any;
  const tools = buildSavantixWebMCPTools();
  const { context: modelContext, surface } = resolveModelContext();
  const nativeSupported = Boolean(modelContext);

  // Idempotency guard: if already registered with an active AbortController, return without double-registering
  const existingController: AbortController | undefined = win.__savantixWebMCPController;
  if (existingController && !existingController.signal.aborted && win.__savantixWebMCP) {
    return {
      nativeSupported,
      surface,
      registeredTools: tools.map((t) => t.name),
      alreadyRegistered: true,
    };
  }

  const controller = new AbortController();
  win.__savantixWebMCPController = controller;

  const registeredTools: string[] = [];
  if (modelContext) {
    for (const tool of tools) {
      try {
        modelContext.registerTool(
          {
            name: tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema,
            annotations: tool.annotations,
            execute: tool.execute,
          },
          { signal: controller.signal }
        );
        registeredTools.push(tool.name);
      } catch {
        // Browser flag restricted or duplicate tool registration
      }
    }
  }

  // Always expose structured fallback registry for extensions & DevTools inspection
  win.__savantixWebMCP = {
    protocol: 'W3C-WebMCP-2026',
    nativeSupported,
    surface,
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: t.annotations,
    })),
    unregister: unregisterSavantixWebMCP,
    invoke: (name: string, args: Record<string, unknown> = {}) => {
      const found = tools.find((t) => t.name === name);
      if (!found) throw new Error(`Unknown WebMCP tool: ${name}`);
      return found.execute(args);
    },
  };

  return {
    nativeSupported,
    surface,
    registeredTools: nativeSupported ? registeredTools : tools.map((t) => t.name),
    alreadyRegistered: false,
  };
}
