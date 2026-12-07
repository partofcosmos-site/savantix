/**
 * Savantix — Wave 2 Cross-AI Blueprint 2026 Test Suite
 * Verifies:
 * 1. public/_routes.json includes /oauth/*, /api/*, /.well-known/*
 * 2. RFC 9728 OAuth Protected Resource & RFC 8414 / RFC 9207 OAuth Authorization Server metadata
 * 3. OAuth 2.1 DCR (/oauth/register) -> Authorize (/oauth/authorize, PKCE S256 + RFC 9207 iss) -> Token (/oauth/token + non-rotating refresh_token)
 * 4. /api/mcp: all 16 MCP_TOOLS have annotations, 405 on GET SSE without ?action=, 200 on ?action=sitemap,
 *    401 with WWW-Authenticate on unauthenticated tools/call, initialize capabilities.resources,
 *    SEP-1865 ui://savantix/dashboard & ui://savantix/flashcards (zero-network text/html;profile=mcp-app)
 * 5. W3C WebMCP bridge (document.modelContext preference, AbortController signal, idempotency guard)
 * 6. Chrome Built-in AI service (strict web-page compliance: no topK/temperature/params, userActivation guard)
 * 7. OpenRouter PKCE service (RFC 7636 S256 challenge, auth URL, /api/v1/auth/keys exchange)
 */

import fs from 'node:fs';
import path from 'node:path';
import { onRequestGet as protectedResourceGet } from '../../functions/.well-known/oauth-protected-resource';
import { onRequestGet as authServerGet } from '../../functions/.well-known/oauth-authorization-server';
import { onRequestPost as oauthRegisterPost } from '../../functions/oauth/register';
import { onRequestGet as oauthAuthorizeGet, onRequestPost as oauthAuthorizePost } from '../../functions/oauth/authorize';
import { onRequestPost as oauthTokenPost } from '../../functions/oauth/token';
import { MCP_TOOLS, MCP_UI_RESOURCES, onRequestGet as mcpGet, onRequestPost as mcpPost } from '../../functions/api/mcp';
import { registerSavantixWebMCP, unregisterSavantixWebMCP } from '../utils/webmcpBridge';
import { ChromeBuiltInAIService } from '../services/chromeBuiltInAIService';
import { OpenRouterPkceService } from '../services/openRouterPkceService';

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function createMockKV() {
  const map = new Map<string, string>();
  return {
    async get(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    async put(key: string, value: string) {
      map.set(key, value);
    },
    async delete(key: string) {
      map.delete(key);
    },
    _map: map,
  };
}

export async function runCrossAiBlueprint2026Tests(): Promise<void> {
  console.log('\n--- Suite 10: Cross-AI Blueprint 2026 (OAuth 2.1, SEP-1865, WebMCP, Zero-Cost AI) ---');
  let passed = 0;

  // Test 1: public/_routes.json
  {
    const routesPath = path.resolve(process.cwd(), 'public/_routes.json');
    const routes = JSON.parse(fs.readFileSync(routesPath, 'utf8'));
    assert(Array.isArray(routes.include), '_routes.json include must be an array');
    assert(routes.include.includes('/api/*'), '_routes.json must include /api/*');
    assert(routes.include.includes('/.well-known/*'), '_routes.json must include /.well-known/*');
    assert(routes.include.includes('/oauth/*'), '_routes.json must include /oauth/*');
    passed++;
    console.log('  [PASS] 1. public/_routes.json includes /api/*, /.well-known/*, and /oauth/*');
  }

  // Test 2: RFC 9728 & RFC 8414 / RFC 9207 discovery metadata
  {
    const prRes = await (protectedResourceGet as any)({
      request: new Request('https://savantix.pages.dev/.well-known/oauth-protected-resource'),
    });
    assert(prRes.status === 200, 'oauth-protected-resource must return 200');
    const prJson = await prRes.json();
    assert(prJson.resource === 'https://savantix.pages.dev/api/mcp', 'resource mismatch');
    assert(
      Array.isArray(prJson.authorization_servers) && prJson.authorization_servers[0] === 'https://savantix.pages.dev',
      'authorization_servers must contain origin'
    );
    assert(prJson.scopes_supported.includes('mcp'), 'scopes_supported must include mcp');
    assert(prJson.bearer_methods_supported.includes('header'), 'bearer_methods_supported must keep header');

    const asRes = await (authServerGet as any)({
      request: new Request('https://savantix.pages.dev/.well-known/oauth-authorization-server'),
    });
    assert(asRes.status === 200, 'oauth-authorization-server must return 200');
    const asJson = await asRes.json();
    assert(asJson.issuer === 'https://savantix.pages.dev', 'issuer must match origin');
    assert(asJson.authorization_endpoint === 'https://savantix.pages.dev/oauth/authorize', 'authorization_endpoint mismatch');
    assert(asJson.token_endpoint === 'https://savantix.pages.dev/oauth/token', 'token_endpoint mismatch');
    assert(asJson.registration_endpoint === 'https://savantix.pages.dev/oauth/register', 'registration_endpoint mismatch');
    assert(asJson.authorization_response_iss_parameter_supported === true, 'RFC 9207 iss flag must be true');
    assert(asJson.code_challenge_methods_supported.length === 1 && asJson.code_challenge_methods_supported[0] === 'S256', 'PKCE must be S256-only');
    assert(asJson.token_endpoint_auth_methods_supported.includes('none'), 'public client none auth must be supported');
    passed++;
    console.log('  [PASS] 2. RFC 9728 & RFC 8414/9207 OAuth discovery metadata verified');
  }

  // Test 3: End-to-end OAuth 2.1 DCR -> Authorize (PKCE S256 + RFC 9207 iss) -> Token -> Refresh
  {
    const kv = createMockKV();
    const env = { SAVANTIX_SYNC_KV: kv };
    const redirectUri = 'https://gemini.google.com/oauth/callback';

    // 3a. Dynamic Client Registration
    const regRes = await (oauthRegisterPost as any)({
      request: new Request('https://savantix.pages.dev/oauth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_name: 'Gemini Remote MCP', redirect_uris: [redirectUri] }),
      }),
      env,
    });
    assert(regRes.status === 201, `DCR expected 201, got ${regRes.status}`);
    const regJson = await regRes.json();
    assert(typeof regJson.client_id === 'string' && regJson.client_id.startsWith('sx_client_'), 'client_id format invalid');

    // 3b. PKCE S256 verifier & challenge
    const verifier = OpenRouterPkceService.generateCodeVerifier();
    const challenge = await OpenRouterPkceService.computeS256Challenge(verifier);

    // 3c. GET /oauth/authorize renders consent HTML
    const authUrl = new URL('https://savantix.pages.dev/oauth/authorize');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', regJson.client_id);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('code_challenge', challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('state', 'xyz123');
    authUrl.searchParams.set('scope', 'mcp');

    const consentRes = await (oauthAuthorizeGet as any)({ request: new Request(authUrl.toString()), env });
    assert(consentRes.status === 200, 'consent page must return 200');
    const consentHtml = await consentRes.text();
    assert(consentHtml.includes('sx_mcp_') && consentHtml.includes('Authorize'), 'consent HTML missing token input');

    // 3d. POST /oauth/authorize issues code + RFC 9207 iss
    const form = new FormData();
    form.set('client_id', regJson.client_id);
    form.set('redirect_uri', redirectUri);
    form.set('code_challenge', challenge);
    form.set('code_challenge_method', 'S256');
    form.set('state', 'xyz123');
    form.set('scope', 'mcp');
    form.set('decision', 'allow');
    form.set('mcp_token', 'sx_mcp_1234567890abcdef1234567890abcdef');

    const approveRes = await (oauthAuthorizePost as any)({
      request: new Request('https://savantix.pages.dev/oauth/authorize', { method: 'POST', body: form }),
      env,
    });
    assert(approveRes.status === 302, `authorize POST expected 302, got ${approveRes.status}`);
    const location = new URL(approveRes.headers.get('Location') || '');
    assert(location.origin + location.pathname === redirectUri, 'redirect target mismatch');
    assert(location.searchParams.get('iss') === 'https://savantix.pages.dev', 'RFC 9207 iss param missing');
    assert(location.searchParams.get('state') === 'xyz123', 'state mismatch');
    const authCode = location.searchParams.get('code') || '';
    assert(authCode.startsWith('sx_code_'), 'missing authorization code');

    // 3e. POST /oauth/token exchanges code with PKCE S256
    const tokParams = new URLSearchParams({
      grant_type: 'authorization_code',
      code: authCode,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      client_id: regJson.client_id,
    });
    const tokRes = await (oauthTokenPost as any)({
      request: new Request('https://savantix.pages.dev/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokParams.toString(),
      }),
      env,
    });
    assert(tokRes.status === 200, `token exchange expected 200, got ${tokRes.status}`);
    const tokJson = await tokRes.json();
    assert(tokJson.access_token === 'sx_mcp_1234567890abcdef1234567890abcdef', 'access_token must bind user sx_mcp_ token');
    assert(tokJson.token_type === 'Bearer', 'token_type must be Bearer');
    assert(typeof tokJson.refresh_token === 'string' && tokJson.refresh_token.startsWith('sx_rt_'), 'refresh_token missing');

    // 3f. Non-rotating refresh_token grant
    const refParams = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: tokJson.refresh_token,
      client_id: regJson.client_id,
    });
    const refRes = await (oauthTokenPost as any)({
      request: new Request('https://savantix.pages.dev/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: refParams.toString(),
      }),
      env,
    });
    assert(refRes.status === 200, 'refresh_token exchange must return 200');
    const refJson = await refRes.json();
    assert(refJson.refresh_token === tokJson.refresh_token, 'refresh_token must be non-rotating');
    assert(refJson.access_token === tokJson.access_token, 'refreshed access_token mismatch');

    passed++;
    console.log('  [PASS] 3. OAuth 2.1 DCR -> PKCE S256 Authorize (RFC 9207 iss) -> Token -> Non-rotating Refresh verified');
  }

  // Test 4: /api/mcp annotations, 405 SSE GET, WWW-Authenticate 401, SEP-1865 ui:// resources
  {
    const kv = createMockKV();
    const env = { SAVANTIX_SYNC_KV: kv };

    // 4a. All 16 MCP_TOOLS have annotations
    assert(MCP_TOOLS.length === 16, `Expected 16 MCP_TOOLS, got ${MCP_TOOLS.length}`);
    for (const tool of MCP_TOOLS as any[]) {
      assert(
        tool.annotations &&
          typeof tool.annotations.readOnlyHint === 'boolean' &&
          typeof tool.annotations.destructiveHint === 'boolean',
        `Tool ${tool.name} missing boolean annotations`
      );
    }
    const summaryTool = (MCP_TOOLS as any[]).find((t) => t.name === 'savantix_get_study_summary');
    const deckTool = (MCP_TOOLS as any[]).find((t) => t.name === 'savantix_create_flashcard_deck');
    assert(summaryTool?._meta?.ui?.resourceUri === 'ui://savantix/dashboard', 'summary tool missing ui://savantix/dashboard');
    assert(deckTool?._meta?.ui?.resourceUri === 'ui://savantix/flashcards', 'deck tool missing ui://savantix/flashcards');

    // 4b. GET /api/mcp with Accept: text/event-stream and no ?action= returns 405 + Allow: POST, OPTIONS
    const sseGetRes = await (mcpGet as any)({
      request: new Request('https://savantix.pages.dev/api/mcp', {
        headers: { Accept: 'text/event-stream' },
      }),
      env,
    });
    assert(sseGetRes.status === 405, `Expected 405 on SSE GET, got ${sseGetRes.status}`);
    assert(sseGetRes.headers.get('Allow') === 'POST, OPTIONS', '405 must include Allow: POST, OPTIONS');

    // 4c. GET /api/mcp?action=sitemap remains 200 OK
    const sitemapRes = await (mcpGet as any)({
      request: new Request('https://savantix.pages.dev/api/mcp?action=sitemap', {
        headers: { Accept: 'text/event-stream' },
      }),
      env,
    });
    assert(sitemapRes.status === 200, 'GET ?action=sitemap must stay 200');

    // 4d. POST initialize advertises resources: {}
    const initRes = await (mcpPost as any)({
      request: new Request('https://savantix.pages.dev/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      }),
      env,
    });
    const initJson = await initRes.json();
    assert(initJson?.result?.capabilities?.resources !== undefined, 'initialize must advertise resources capability');

    // 4e. POST resources/list and resources/read return zero-network SEP-1865 HTML
    assert(MCP_UI_RESOURCES.length === 2, 'Expected 2 SEP-1865 UI resources');
    const listRes = await (mcpPost as any)({
      request: new Request('https://savantix.pages.dev/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'resources/list', params: {} }),
      }),
      env,
    });
    const listJson = await listRes.json();
    assert(listJson.result.resources.length === 2, 'resources/list must return 2 UI resources');

    for (const uri of ['ui://savantix/dashboard', 'ui://savantix/flashcards']) {
      const readRes = await (mcpPost as any)({
        request: new Request('https://savantix.pages.dev/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri } }),
        }),
        env,
      });
      const readJson = await readRes.json();
      const item = readJson.result.contents[0];
      assert(item.mimeType === 'text/html;profile=mcp-app', `${uri} wrong mimeType`);
      assert(!/https?:\/\//i.test(item.text), `${uri} HTML must be zero-network (no external URLs)`);
    }

    // 4f. POST tools/call without token returns 401 with WWW-Authenticate
    const unauthRes = await (mcpPost as any)({
      request: new Request('https://savantix.pages.dev/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'savantix_get_weak_spots', arguments: {} } }),
      }),
      env,
    });
    assert(unauthRes.status === 401, `Expected 401, got ${unauthRes.status}`);
    const wwwAuth = unauthRes.headers.get('WWW-Authenticate') || '';
    assert(
      wwwAuth.includes('resource_metadata="https://savantix.pages.dev/.well-known/oauth-protected-resource"') &&
        wwwAuth.includes('scope="mcp"'),
      `Invalid WWW-Authenticate header: ${wwwAuth}`
    );

    passed++;
    console.log('  [PASS] 4. /api/mcp annotations (16/16), 405 SSE GET, 401 WWW-Authenticate, and SEP-1865 ui:// verified');
  }

  // Test 5: W3C WebMCP bridge prefers document.modelContext + AbortController + idempotency
  {
    const g = globalThis as any;
    const prevWindow = g.window;
    const prevDocument = g.document;
    const prevNavigatorDesc = Object.getOwnPropertyDescriptor(g, 'navigator');

    const registered: Array<{ tool: any; signal: AbortSignal | undefined }> = [];
    g.window = {};
    g.document = {
      modelContext: {
        registerTool(tool: any, opts?: { signal?: AbortSignal }) {
          registered.push({ tool, signal: opts?.signal });
        },
      },
    };
    Object.defineProperty(g, 'navigator', {
      value: {
        modelContext: {
          registerTool() {
            throw new Error('Should prefer document.modelContext over navigator.modelContext');
          },
        },
      },
      configurable: true,
      writable: true,
    });

    try {
      const first = registerSavantixWebMCP();
      assert(first.nativeSupported === true, 'WebMCP should detect document.modelContext');
      assert(first.surface === 'document.modelContext', 'WebMCP must prefer document.modelContext');
      assert(registered.length >= 3, 'WebMCP must register core tools');
      assert(registered.every((r) => r.signal instanceof AbortSignal), 'WebMCP must pass AbortController signal');
      assert(
        registered.every((r) => typeof r.tool.annotations?.readOnlyHint === 'boolean'),
        'WebMCP tools must include readOnlyHint annotations'
      );
      assert(g.window.__savantixWebMCPController instanceof AbortController, '__savantixWebMCPController guard missing');

      // Second call must be idempotent (no duplicate registrations)
      const countBefore = registered.length;
      const second = registerSavantixWebMCP();
      assert(second.alreadyRegistered === true, 'Second registerSavantixWebMCP call should be idempotent');
      assert(registered.length === countBefore, 'Idempotency guard failed: tools registered twice');

      unregisterSavantixWebMCP();
      assert(registered[0].signal?.aborted === true, 'unregisterSavantixWebMCP should abort controller signal');
    } finally {
      g.window = prevWindow;
      g.document = prevDocument;
      if (prevNavigatorDesc) {
        Object.defineProperty(g, 'navigator', prevNavigatorDesc);
      } else {
        delete g.navigator;
      }
    }

    passed++;
    console.log('  [PASS] 5. W3C WebMCP bridge (document.modelContext + AbortController + idempotency) verified');
  }

  // Test 6: Chrome Built-in AI service strict web-page compliance
  {
    const g = globalThis as any;
    const prevSelf = g.self;
    const prevNavigatorDesc = Object.getOwnPropertyDescriptor(g, 'navigator');

    let capturedCreateOpts: any = null;
    let destroyed: boolean = false;

    try {
      // 6a. Downloadable without userActivation must reject cleanly
      g.self = {
        LanguageModel: {
          availability: async () => 'downloadable',
          create: async (opts: any) => {
            capturedCreateOpts = opts;
            return { prompt: async () => 'ok', destroy: () => { destroyed = true; } };
          },
        },
      };
      Object.defineProperty(g, 'navigator', {
        value: { userActivation: { isActive: false } },
        configurable: true,
        writable: true,
      });

      let threwOnNoGesture = false;
      try {
        await ChromeBuiltInAIService.prompt('Explain torque', 'Be concise', { allowDownloadOnGesture: true });
      } catch {
        threwOnNoGesture = true;
      }
      assert(threwOnNoGesture, 'downloadable model must require navigator.userActivation.isActive');

      // 6b. Available model prompts cleanly without topK/temperature
      g.self = {
        LanguageModel: {
          availability: async () => 'available',
          create: async (opts: any) => {
            capturedCreateOpts = opts;
            return {
              prompt: async (p: string) => `Nano reply: ${p}`,
              destroy: () => {
                destroyed = true;
              },
            };
          },
        },
      };

      const reply = await ChromeBuiltInAIService.prompt('What is F=ma?', 'Physics tutor');
      assert(reply === 'Nano reply: What is F=ma?', 'Unexpected Nano reply');
      assert(!('topK' in (capturedCreateOpts || {})), 'Must NOT pass topK to LanguageModel.create()');
      assert(!('temperature' in (capturedCreateOpts || {})), 'Must NOT pass temperature to LanguageModel.create()');
      assert(Boolean(destroyed), 'LanguageModel session must be destroyed after prompt');
    } finally {
      g.self = prevSelf;
      if (prevNavigatorDesc) {
        Object.defineProperty(g, 'navigator', prevNavigatorDesc);
      } else {
        delete g.navigator;
      }
    }

    passed++;
    console.log('  [PASS] 6. Chrome Built-in AI service (no topK/temperature/params + userActivation guard) verified');
  }

  // Test 7: OpenRouter PKCE S256 challenge & exchange
  {
    // RFC 7636 Appendix B test vector
    const rfcVerifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const expectedChallenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
    const actualChallenge = await OpenRouterPkceService.computeS256Challenge(rfcVerifier);
    assert(actualChallenge === expectedChallenge, `PKCE S256 mismatch: ${actualChallenge}`);

    const url = OpenRouterPkceService.buildAuthUrl('https://savantix.pages.dev/settings', actualChallenge);
    const parsed = new URL(url);
    assert(parsed.origin === 'https://openrouter.ai' && parsed.pathname === '/auth', 'Auth URL origin/path mismatch');
    assert(parsed.searchParams.get('code_challenge_method') === 'S256', 'code_challenge_method must be S256');
    assert(parsed.searchParams.get('code_challenge') === expectedChallenge, 'code_challenge query mismatch');

    let fetchedUrl = '';
    let fetchedBody: any = null;
    const mockFetch = (async (u: any, init: any) => {
      fetchedUrl = String(u);
      fetchedBody = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify({ key: 'sk-or-v1-test-pkce-key', user_id: 'usr_1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const exchanged = await OpenRouterPkceService.exchangeCodeForKey('or_code_abc', rfcVerifier, mockFetch);
    assert(fetchedUrl === 'https://openrouter.ai/api/v1/auth/keys', 'Must POST to OpenRouter /api/v1/auth/keys');
    assert(fetchedBody.code === 'or_code_abc' && fetchedBody.code_verifier === rfcVerifier && fetchedBody.code_challenge_method === 'S256', 'Exchange payload invalid');
    assert(exchanged.key === 'sk-or-v1-test-pkce-key', 'Exchanged key mismatch');

    OpenRouterPkceService.setEphemeralKey(exchanged.key, 'memory');
    assert(OpenRouterPkceService.getEphemeralKey() === 'sk-or-v1-test-pkce-key', 'In-memory ephemeral key retrieval failed');
    OpenRouterPkceService.clearEphemeralKey();
    assert(OpenRouterPkceService.getEphemeralKey() === '', 'Clear ephemeral key failed');

    passed++;
    console.log('  [PASS] 7. OpenRouter PKCE S256 (RFC 7636 vector + /api/v1/auth/keys + ephemeral storage) verified');
  }

  console.log(`✅ Suite 10 (Cross-AI Blueprint 2026): ${passed}/7 tests passed!\n`);
}
