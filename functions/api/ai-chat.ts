interface Env {
  AI?: {
    run: (model: string, input: any) => Promise<any>;
  };
}

const ALLOWED_MODELS = [
  '@cf/openai/gpt-oss-120b',
  '@cf/qwen/qwen3.8-27b',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/openai/gpt-oss-20b',
  '@cf/meta/llama-3.1-8b-instruct-fast',
];

const DEFAULT_FALLBACK_ORDER = [
  '@cf/openai/gpt-oss-120b',
  '@cf/qwen/qwen3.8-27b',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/meta/llama-3.1-8b-instruct-fast',
];

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

function extractResponseText(aiRes: any): string {
  if (!aiRes) return '';
  if (typeof aiRes === 'string') return aiRes;
  if (typeof aiRes.response === 'string') return aiRes.response;
  const msg = aiRes?.choices?.[0]?.message;
  if (msg) {
    const main = typeof msg.content === 'string' ? msg.content : '';
    const rawThink = typeof msg.reasoning_content === 'string' ? msg.reasoning_content.trim() : '';
    const think = rawThink ? `<think>\n${rawThink}\n</think>\n\n` : '';
    if (main) return think + main;
    if (rawThink) return rawThink;
  }
  if (typeof aiRes.output_text === 'string') return aiRes.output_text;
  if (Array.isArray(aiRes.output)) {
    const thinkParts: string[] = [];
    const mainParts: string[] = [];
    for (const item of aiRes.output) {
      if (Array.isArray(item?.content)) {
        for (const c of item.content) {
          if (typeof c?.text === 'string' && c.text.trim()) {
            if (item?.type === 'reasoning' || c?.type === 'reasoning_text') {
              thinkParts.push(c.text.trim());
            } else {
              mainParts.push(c.text.trim());
            }
          }
        }
      }
    }
    const thinkBlock = thinkParts.length ? `<think>\n${thinkParts.join('\n')}\n</think>\n\n` : '';
    if (mainParts.length) return thinkBlock + mainParts.join('\n\n');
    if (thinkParts.length) return thinkParts.join('\n\n');
  }
  return '';
}

export async function onRequest(context: { request: Request; env: Env }) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: corsHeaders,
    });
  }

  try {
    const body: any = await request.json();
    const prompt = String(body?.prompt || '').trim();
    const systemPrompt = String(
      body?.systemPrompt ||
        'You are Savantix AI. Provide rigorous, concise, first-principles answers with clean Markdown and LaTeX math.'
    );
    const jsonMode = Boolean(body?.jsonMode);
    const requestedModel = typeof body?.model === 'string' ? body.model.trim() : '';

    if (!prompt && !Array.isArray(body?.messages)) {
      return new Response(JSON.stringify({ error: 'Prompt or messages required' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    if (!env?.AI) {
      return new Response(
        JSON.stringify({ success: false, error: 'Workers AI binding unavailable' }),
        { status: 503, headers: corsHeaders }
      );
    }

    const messages = Array.isArray(body?.messages) && body.messages.length
      ? body.messages
      : [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ];

    const effectiveSystem = messages
      .filter((m: any) => m.role === 'system')
      .map((m: any) => String(m.content || '').trim())
      .filter(Boolean)
      .join('\n\n') || systemPrompt;

    const nonSystemMessages = messages.filter((m: any) => m.role !== 'system');
    const cleanGptOssInput =
      prompt ||
      (nonSystemMessages.length === 1 && nonSystemMessages[0].role === 'user'
        ? String(nonSystemMessages[0].content || '').trim()
        : nonSystemMessages
            .map((m: any) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${String(m.content || '').trim()}`)
            .join('\n\n'));

    const orderedModels =
      requestedModel && ALLOWED_MODELS.includes(requestedModel)
        ? [requestedModel, ...DEFAULT_FALLBACK_ORDER.filter((m) => m !== requestedModel)]
        : DEFAULT_FALLBACK_ORDER;

    let content = '';
    let usedModel = '';
    let lastErr = '';

    for (const model of orderedModels) {
      try {
        const inputPayload = model.includes('gpt-oss')
          ? {
              instructions: effectiveSystem,
              input: cleanGptOssInput,
              max_output_tokens: 1800,
            }
          : {
              messages,
              max_tokens: 1800,
            };
        const aiRes = await env.AI.run(model, inputPayload);
        const extracted = extractResponseText(aiRes).trim();
        if (extracted) {
          content = extracted;
          usedModel = model;
          break;
        }
      } catch (e: any) {
        lastErr = `${model}: ${e?.message || e}`;
      }
    }

    if (!content) {
      return new Response(
        JSON.stringify({ success: false, error: lastErr || 'All Workers AI models failed' }),
        { status: 502, headers: corsHeaders }
      );
    }

    if (jsonMode) {
      let parsed: any = null;
      const stripped = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      try {
        const cleaned = stripped.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        const match = stripped.match(/\{[\s\S]*\}/);
        if (match) {
          try { parsed = JSON.parse(match[0]); } catch {}
        }
      }
      return new Response(
        JSON.stringify({ success: true, provider: 'cloudflare-workers-ai', model: usedModel, json: parsed, text: stripped }),
        { status: 200, headers: corsHeaders }
      );
    }

    return new Response(
      JSON.stringify({ success: true, provider: 'cloudflare-workers-ai', model: usedModel, text: content }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || 'AI request failed' }),
      { status: 500, headers: corsHeaders }
    );
  }
}
