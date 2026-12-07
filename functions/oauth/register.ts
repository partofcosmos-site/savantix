// RFC 7591 OAuth 2.1 Dynamic Client Registration (DCR) for Savantix Remote MCP
// Required by Gemini, ChatGPT, and Claude Remote MCP connectors.

interface Env {
  SAVANTIX_SYNC_KV: KVNamespace;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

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

function randomHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204, headers: CORS });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(
      JSON.stringify({ error: 'invalid_client_metadata', error_description: 'Request body must be valid JSON.' }),
      { status: 400, headers: CORS }
    );
  }

  const rawRedirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
  const redirectUris = rawRedirectUris
    .map((u) => String(u || '').trim())
    .filter((u) => u.length > 0 && u.length <= 512 && isAllowedRedirectUri(u));

  if (redirectUris.length === 0) {
    return new Response(
      JSON.stringify({
        error: 'invalid_redirect_uri',
        error_description: 'At least one valid https:// or localhost redirect_uri is required.',
      }),
      { status: 400, headers: CORS }
    );
  }

  const clientName = String(body.client_name || 'Remote MCP Client').trim().slice(0, 120);
  const clientId = `sx_client_${randomHex(16)}`;
  const issuedAt = Math.floor(Date.now() / 1000);

  const clientRecord = {
    client_id: clientId,
    client_name: clientName,
    redirect_uris: redirectUris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    client_id_issued_at: issuedAt,
  };

  await env.SAVANTIX_SYNC_KV.put(`oauth_client_${clientId}`, JSON.stringify(clientRecord), {
    expirationTtl: 60 * 60 * 24 * 90, // 90 days
  });

  return new Response(JSON.stringify(clientRecord), {
    status: 201,
    headers: CORS,
  });
};
