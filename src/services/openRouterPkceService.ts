// OpenRouter Browser-Only OAuth PKCE (S256) Service
// Implements https://openrouter.ai/auth?callback_url=...&code_challenge=...&code_challenge_method=S256
// -> POST https://openrouter.ai/api/v1/auth/keys
// Respects OpenRouter's browser security guidance: defaults to in-memory/sessionStorage scope
// rather than forced permanent localStorage persistence.

const PKCE_VERIFIER_STORAGE_KEY = 'savantix_openrouter_pkce_verifier_v1';
const SESSION_KEY_STORAGE_KEY = 'savantix_openrouter_pkce_session_key_v1';

export type OpenRouterKeyStorageMode = 'memory' | 'session';

export interface OpenRouterPkceExchangeResult {
  key: string;
  userId?: string;
}

let inMemoryOpenRouterKey = '';

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export class OpenRouterPkceService {
  public static readonly AUTH_BASE_URL = 'https://openrouter.ai/auth';
  public static readonly KEYS_EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';
  public static readonly SECURITY_NOTICE =
    'OpenRouter PKCE issues a browser-held API key. For safety, Savantix defaults to session-only memory and recommends setting a spending cap in OpenRouter.';

  public static generateCodeVerifier(byteLength = 32): string {
    const bytes = new Uint8Array(Math.max(32, Math.min(96, byteLength)));
    crypto.getRandomValues(bytes);
    return base64UrlEncode(bytes);
  }

  public static async computeS256Challenge(verifier: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return base64UrlEncode(new Uint8Array(digest));
  }

  public static buildAuthUrl(callbackUrl: string, codeChallenge: string): string {
    const url = new URL(this.AUTH_BASE_URL);
    url.searchParams.set('callback_url', callbackUrl);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  public static savePendingVerifier(verifier: string): void {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(PKCE_VERIFIER_STORAGE_KEY, verifier);
      }
    } catch {
      // ignore restricted storage
    }
  }

  public static consumePendingVerifier(): string {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const val = sessionStorage.getItem(PKCE_VERIFIER_STORAGE_KEY) || '';
        sessionStorage.removeItem(PKCE_VERIFIER_STORAGE_KEY);
        return val;
      }
    } catch {
      // ignore restricted storage
    }
    return '';
  }

  public static async preparePkceRedirect(callbackUrl?: string): Promise<{
    authUrl: string;
    codeVerifier: string;
    codeChallenge: string;
  }> {
    const resolvedCallback =
      callbackUrl ||
      (typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://savantix.pages.dev/settings');

    const codeVerifier = this.generateCodeVerifier();
    const codeChallenge = await this.computeS256Challenge(codeVerifier);
    this.savePendingVerifier(codeVerifier);
    const authUrl = this.buildAuthUrl(resolvedCallback, codeChallenge);
    return { authUrl, codeVerifier, codeChallenge };
  }

  public static async exchangeCodeForKey(
    code: string,
    explicitVerifier?: string,
    fetchImpl: typeof fetch = fetch
  ): Promise<OpenRouterPkceExchangeResult> {
    const cleanCode = (code || '').trim();
    if (!cleanCode) {
      throw new Error('Missing OpenRouter PKCE authorization code.');
    }

    const codeVerifier = (explicitVerifier || this.consumePendingVerifier()).trim();
    if (!codeVerifier) {
      throw new Error('Missing PKCE code_verifier in session. Please start Connect OpenRouter again.');
    }

    const res = await fetchImpl(this.KEYS_EXCHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: cleanCode,
        code_verifier: codeVerifier,
        code_challenge_method: 'S256',
      }),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ error: { message: `HTTP ${res.status}` } }));
      const msg = (errBody as any)?.error?.message || (errBody as any)?.message || `HTTP ${res.status}`;
      throw new Error(`OpenRouter PKCE exchange failed: ${msg}`);
    }

    const data = (await res.json()) as { key?: string; user_id?: string };
    const key = String(data?.key || '').trim();
    if (!key) {
      throw new Error('OpenRouter PKCE response did not include an API key.');
    }
    return { key, userId: data.user_id };
  }

  public static setEphemeralKey(key: string, mode: OpenRouterKeyStorageMode = 'session'): void {
    const clean = (key || '').trim();
    inMemoryOpenRouterKey = clean;
    try {
      if (typeof sessionStorage !== 'undefined') {
        if (mode === 'session' && clean) {
          sessionStorage.setItem(SESSION_KEY_STORAGE_KEY, clean);
        } else {
          sessionStorage.removeItem(SESSION_KEY_STORAGE_KEY);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  public static getEphemeralKey(): string {
    if (inMemoryOpenRouterKey) return inMemoryOpenRouterKey;
    try {
      if (typeof sessionStorage !== 'undefined') {
        const stored = sessionStorage.getItem(SESSION_KEY_STORAGE_KEY) || '';
        if (stored) {
          inMemoryOpenRouterKey = stored;
          return stored;
        }
      }
    } catch {
      // ignore storage errors
    }
    return '';
  }

  public static clearEphemeralKey(): void {
    inMemoryOpenRouterKey = '';
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(SESSION_KEY_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
}
