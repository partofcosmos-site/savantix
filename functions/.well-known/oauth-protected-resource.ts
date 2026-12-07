// RFC 9728 OAuth Protected Resource Metadata for Savantix Cross-AI Study MCP
// Allows Gemini, ChatGPT, and Claude Remote MCP clients to discover /api/mcp and OAuth 2.1 endpoints cleanly.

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
      resource: `${origin}/api/mcp`,
      authorization_servers: [origin],
      bearer_methods_supported: ['header', 'query'],
      scopes_supported: ['mcp', 'study:read', 'study:write'],
      resource_documentation: `${origin}/mcp`,
    }),
    {
      status: 200,
      headers: HEADERS,
    }
  );
};
