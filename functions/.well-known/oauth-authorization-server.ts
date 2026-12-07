// RFC 8414 OAuth 2.1 Authorization Server Metadata for Savantix Remote MCP
// Includes Dynamic Client Registration (/oauth/register, required by Gemini),
// RFC 9207 issuer identification, and PKCE S256-only public client support.

const HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'public, max-age=3600',
};

export const onRequestOptions: PagesFunction = async () => new Response(null, { status: 204, headers: HEADERS });

export const onRequestGet: PagesFunction = async ({ request }) => {
  const origin = new URL(request.url).origin;
  return new Response(
    JSON.stringify({
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['mcp', 'study:read', 'study:write'],
      authorization_response_iss_parameter_supported: true,
    }),
    {
      status: 200,
      headers: HEADERS,
    }
  );
};
