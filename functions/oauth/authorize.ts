// OAuth 2.1 Authorization Endpoint for Savantix Remote MCP
// Enforces PKCE S256-only, validates registered redirect_uri, binds the user's private sx_mcp_ token,
// and returns RFC 9207 `iss` parameter on every authorization redirect.

interface Env {
  SAVANTIX_SYNC_KV: KVNamespace;
}

interface OAuthClientRecord {
  client_id: string;
  client_name: string;
  redirect_uris: string[];
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function randomHex(byteLen = 24): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function isAllowedRedirectUri(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:') return true;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function loadRegisteredClient(kv: KVNamespace, clientId: string): Promise<OAuthClientRecord | null> {
  if (!clientId) return null;
  const raw = await kv.get(`oauth_client_${clientId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OAuthClientRecord;
  } catch {
    return null;
  }
}

function renderErrorPage(title: string, detail: string, status = 400): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)} — Savantix OAuth</title>
<style>
  body{margin:0;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px}
  .card{max-width:460px;width:100%;background:#18181b;border:1px solid #27272a;border-radius:12px;padding:24px}
  h1{font-size:18px;margin:0 0 8px;color:#f87171}
  p{font-size:14px;line-height:1.5;color:#a1a1aa;margin:0}
</style>
</head>
<body><div class="card"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(detail)}</p></div></body>
</html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function renderConsentPage(params: {
  clientName: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  scope: string;
  resource: string;
  errorMessage?: string;
}): Response {
  const scopes = (params.scope || 'mcp').split(/\s+/).filter(Boolean);
  const scopeItems = scopes.map((s) => `<li><code>${escapeHtml(s)}</code></li>`).join('');
  const errBanner = params.errorMessage
    ? `<div class="err">${escapeHtml(params.errorMessage)}</div>`
    : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Authorize ${escapeHtml(params.clientName)} — Savantix MCP</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px}
  .card{max-width:480px;width:100%;background:#18181b;border:1px solid #27272a;border-radius:14px;padding:26px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
  .badge{display:inline-block;font-family:ui-monospace,monospace;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#fb923c;background:rgba(234,88,12,.14);border:1px solid rgba(234,88,12,.35);padding:3px 8px;border-radius:999px;margin-bottom:12px}
  h1{font-size:20px;margin:0 0 6px}
  .sub{font-size:13px;color:#a1a1aa;margin:0 0 18px;line-height:1.5}
  .scopes{background:#09090b;border:1px solid #27272a;border-radius:8px;padding:10px 14px;margin-bottom:16px}
  .scopes-title{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#71717a;margin-bottom:6px}
  ul{margin:0;padding-left:18px;font-size:13px;color:#d4d4d8}
  label{display:block;font-size:12px;font-weight:600;color:#e4e4e7;margin-bottom:6px}
  input[type=text]{width:100%;padding:10px 12px;border-radius:8px;border:1px solid #3f3f46;background:#09090b;color:#fafafa;font-family:ui-monospace,monospace;font-size:13px}
  input[type=text]:focus{outline:none;border-color:#6366f1}
  .hint{font-size:12px;color:#a1a1aa;margin:6px 0 14px;line-height:1.45}
  .row{display:flex;gap:10px;margin-top:16px}
  button{cursor:pointer;border-radius:8px;padding:10px 14px;font-weight:600;font-size:13px;border:1px solid transparent}
  .btn-primary{flex:1;background:#4f46e5;color:#fff}
  .btn-primary:hover{background:#4338ca}
  .btn-secondary{background:#27272a;color:#e4e4e7;border-color:#3f3f46}
  .btn-secondary:hover{background:#3f3f46}
  .btn-link{background:transparent;color:#818cf8;padding:0;font-size:12px;text-decoration:underline;margin-bottom:10px}
  .err{background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.35);color:#fca5a5;padding:10px 12px;border-radius:8px;font-size:13px;margin-bottom:14px}
</style>
</head>
<body>
  <div class="card">
    <div class="badge">Savantix OAuth 2.1 · PKCE S256</div>
    <h1>Connect ${escapeHtml(params.clientName)}</h1>
    <p class="sub">Authorize this AI client to access your private Savantix MCP study workspace. Your token stays bound to your private KV namespace.</p>
    ${errBanner}
    <div class="scopes">
      <div class="scopes-title">Requested Scopes</div>
      <ul>${scopeItems}</ul>
    </div>
    <form method="POST" action="/oauth/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
      <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
      <input type="hidden" name="code_challenge_method" value="S256" />
      <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
      <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />
      <input type="hidden" name="resource" value="${escapeHtml(params.resource)}" />
      <label for="mcp_token">Your Private Savantix MCP Token (<code>sx_mcp_...</code>)</label>
      <input id="mcp_token" name="mcp_token" type="text" required minlength="16" placeholder="sx_mcp_..." autocomplete="off" />
      <p class="hint">Find this in Savantix &rarr; Cross-AI MCP Studio, or generate a new private workspace token right here.</p>
      <button type="button" class="btn-link" id="genBtn">Generate a fresh sx_mcp_ token</button>
      <div class="row">
        <button type="submit" name="decision" value="deny" class="btn-secondary" formnovalidate>Deny</button>
        <button type="submit" name="decision" value="allow" class="btn-primary">Authorize &amp; Connect</button>
      </div>
    </form>
  </div>
  <script>
    (function(){
      var input = document.getElementById('mcp_token');
      try {
        var saved = localStorage.getItem('savantix_private_mcp_token_v1');
        if (saved && saved.length >= 16 && !input.value) input.value = saved;
      } catch(e) {}
      document.getElementById('genBtn').addEventListener('click', function(){
        var arr = new Uint8Array(24);
        crypto.getRandomValues(arr);
        var hex = Array.from(arr, function(b){ return b.toString(16).padStart(2, '0'); }).join('');
        var tok = 'sx_mcp_' + hex;
        input.value = tok;
        try { localStorage.setItem('savantix_private_mcp_token_v1', tok); } catch(e) {}
      });
    })();
  </script>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const responseType = (url.searchParams.get('response_type') || '').trim();
  const clientId = (url.searchParams.get('client_id') || '').trim();
  const redirectUri = (url.searchParams.get('redirect_uri') || '').trim();
  const codeChallenge = (url.searchParams.get('code_challenge') || '').trim();
  const codeChallengeMethod = (url.searchParams.get('code_challenge_method') || '').trim();
  const state = (url.searchParams.get('state') || '').trim();
  const scope = (url.searchParams.get('scope') || 'mcp').trim();
  const resource = (url.searchParams.get('resource') || `${url.origin}/api/mcp`).trim();

  if (responseType !== 'code') {
    return renderErrorPage('Unsupported Response Type', 'OAuth 2.1 requires response_type=code.');
  }
  if (!clientId || !redirectUri || !isAllowedRedirectUri(redirectUri)) {
    return renderErrorPage('Invalid Client or Redirect URI', 'A registered client_id and valid https:// or localhost redirect_uri are required.');
  }
  if (!codeChallenge || codeChallengeMethod !== 'S256') {
    return renderErrorPage('PKCE S256 Required', 'OAuth 2.1 requires code_challenge with code_challenge_method=S256.');
  }

  const client = await loadRegisteredClient(env.SAVANTIX_SYNC_KV, clientId);
  if (!client) {
    return renderErrorPage('Unknown OAuth Client', 'Register first via POST /oauth/register (RFC 7591).');
  }
  if (!client.redirect_uris.includes(redirectUri)) {
    return renderErrorPage('Redirect URI Mismatch', 'The supplied redirect_uri does not match this client registration.');
  }

  return renderConsentPage({
    clientName: client.client_name || clientId,
    clientId,
    redirectUri,
    codeChallenge,
    state,
    scope,
    resource,
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const origin = new URL(request.url).origin;
  const form = await request.formData();

  const clientId = String(form.get('client_id') || '').trim();
  const redirectUri = String(form.get('redirect_uri') || '').trim();
  const codeChallenge = String(form.get('code_challenge') || '').trim();
  const codeChallengeMethod = String(form.get('code_challenge_method') || '').trim();
  const state = String(form.get('state') || '').trim();
  const scope = String(form.get('scope') || 'mcp').trim();
  const resource = String(form.get('resource') || `${origin}/api/mcp`).trim();
  const decision = String(form.get('decision') || 'allow').trim();
  const mcpToken = String(form.get('mcp_token') || '').trim();

  if (!clientId || !redirectUri || !isAllowedRedirectUri(redirectUri)) {
    return renderErrorPage('Invalid Authorization Request', 'Missing or invalid client_id / redirect_uri.');
  }
  if (!codeChallenge || codeChallengeMethod !== 'S256') {
    return renderErrorPage('PKCE S256 Required', 'OAuth 2.1 requires code_challenge_method=S256.');
  }

  const client = await loadRegisteredClient(env.SAVANTIX_SYNC_KV, clientId);
  if (!client || !client.redirect_uris.includes(redirectUri)) {
    return renderErrorPage('Client Verification Failed', 'Unknown client_id or unregistered redirect_uri.');
  }

  const redirect = new URL(redirectUri);
  // RFC 9207: Always include `iss` in authorization response
  redirect.searchParams.set('iss', origin);
  if (state) redirect.searchParams.set('state', state);

  if (decision === 'deny') {
    redirect.searchParams.set('error', 'access_denied');
    redirect.searchParams.set('error_description', 'User denied authorization.');
    return Response.redirect(redirect.toString(), 302);
  }

  if (!mcpToken || mcpToken.length < 16) {
    return renderConsentPage({
      clientName: client.client_name || clientId,
      clientId,
      redirectUri,
      codeChallenge,
      state,
      scope,
      resource,
      errorMessage: 'Please enter or generate a valid Savantix MCP token (at least 16 characters, e.g., sx_mcp_...).',
    });
  }

  const code = `sx_code_${randomHex(24)}`;
  await env.SAVANTIX_SYNC_KV.put(
    `oauth_code_${code}`,
    JSON.stringify({
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      scope,
      resource,
      mcp_token: mcpToken,
      created_at: new Date().toISOString(),
    }),
    { expirationTtl: 600 }
  );

  redirect.searchParams.set('code', code);
  return Response.redirect(redirect.toString(), 302);
};
