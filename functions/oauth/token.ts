// OAuth 2.1 Token Endpoint for Savantix Remote MCP
// Verifies PKCE S256 code_verifier, supports authorization_code & non-rotating refresh_token grants,
// and issues Bearer access tokens directly compatible with /api/mcp.

interface Env {
  SAVANTIX_SYNC_KV: KVNamespace;
}

interface AuthCodeRecord {
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: 'S256';
  scope: string;
  resource?: string;
  mcp_token: string;
  created_at: string;
}

interface RefreshTokenRecord {
  client_id: string;
  scope: string;
  mcp_token: string;
  created_at: string;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
};

function oauthError(error: string, errorDescription: string, status = 400): Response {
  return new Response(JSON.stringify({ error, error_description: errorDescription }), {
    status,
    headers: CORS,
  });
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function computeS256Challenge(codeVerifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
  return base64UrlEncode(new Uint8Array(digest));
}

function randomHex(byteLen = 24): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function parseTokenBody(request: Request): Promise<Record<string, string>> {
  const ct = (request.headers.get('Content-Type') || '').toLowerCase();
  if (ct.includes('application/json')) {
    const json = (await request.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(json || {})) {
      if (v != null) out[k] = String(v);
    }
    return out;
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  params.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204, headers: CORS });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: Record<string, string>;
  try {
    body = await parseTokenBody(request);
  } catch {
    return oauthError('invalid_request', 'Unable to parse token request body.');
  }

  const grantType = (body.grant_type || '').trim();

  if (grantType === 'authorization_code') {
    const code = (body.code || '').trim();
    const codeVerifier = (body.code_verifier || '').trim();
    const redirectUri = (body.redirect_uri || '').trim();
    const clientId = (body.client_id || '').trim();

    if (!code || !codeVerifier || !redirectUri || !clientId) {
      return oauthError('invalid_request', 'code, code_verifier, redirect_uri, and client_id are required.');
    }

    const kvKey = `oauth_code_${code}`;
    const raw = await env.SAVANTIX_SYNC_KV.get(kvKey);
    if (!raw) {
      return oauthError('invalid_grant', 'Authorization code is invalid or expired.');
    }
    // Single-use authorization code
    await env.SAVANTIX_SYNC_KV.delete(kvKey);

    let record: AuthCodeRecord;
    try {
      record = JSON.parse(raw) as AuthCodeRecord;
    } catch {
      return oauthError('invalid_grant', 'Corrupted authorization code record.');
    }

    if (record.client_id !== clientId || record.redirect_uri !== redirectUri) {
      return oauthError('invalid_grant', 'client_id or redirect_uri mismatch.');
    }

    const expectedChallenge = await computeS256Challenge(codeVerifier);
    if (expectedChallenge !== record.code_challenge) {
      return oauthError('invalid_grant', 'PKCE S256 code_verifier validation failed.');
    }

    // Issue non-rotating refresh token for multi-session stability across remote MCP clients
    const refreshToken = `sx_rt_${randomHex(24)}`;
    const rtRecord: RefreshTokenRecord = {
      client_id: clientId,
      scope: record.scope || 'mcp',
      mcp_token: record.mcp_token,
      created_at: new Date().toISOString(),
    };
    await env.SAVANTIX_SYNC_KV.put(`oauth_refresh_${refreshToken}`, JSON.stringify(rtRecord), {
      expirationTtl: 60 * 60 * 24 * 90, // 90 days
    });

    return new Response(
      JSON.stringify({
        access_token: record.mcp_token,
        token_type: 'Bearer',
        expires_in: 86400,
        refresh_token: refreshToken,
        scope: record.scope || 'mcp',
      }),
      { status: 200, headers: CORS }
    );
  }

  if (grantType === 'refresh_token') {
    const refreshToken = (body.refresh_token || '').trim();
    const clientId = (body.client_id || '').trim();
    if (!refreshToken) {
      return oauthError('invalid_request', 'refresh_token is required.');
    }

    const raw = await env.SAVANTIX_SYNC_KV.get(`oauth_refresh_${refreshToken}`);
    if (!raw) {
      return oauthError('invalid_grant', 'Refresh token is invalid or expired.');
    }

    let record: RefreshTokenRecord;
    try {
      record = JSON.parse(raw) as RefreshTokenRecord;
    } catch {
      return oauthError('invalid_grant', 'Corrupted refresh token record.');
    }

    if (clientId && record.client_id !== clientId) {
      return oauthError('invalid_grant', 'client_id mismatch for refresh_token.');
    }

    // Non-rotating refresh token compatibility: preserve the same refresh_token
    return new Response(
      JSON.stringify({
        access_token: record.mcp_token,
        token_type: 'Bearer',
        expires_in: 86400,
        refresh_token: refreshToken,
        scope: record.scope || 'mcp',
      }),
      { status: 200, headers: CORS }
    );
  }

  return oauthError('unsupported_grant_type', 'Only authorization_code and refresh_token grants are supported.');
};
