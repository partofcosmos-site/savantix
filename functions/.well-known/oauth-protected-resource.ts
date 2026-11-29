// RFC 9728 OAuth Protected Resource Metadata for Savantix Cross-AI Study MCP
// Allows Gemini, ChatGPT, and Claude Remote MCP clients to discover /api/mcp cleanly.

export const onRequestGet: PagesFunction = async ({ request }) => {
  const origin = new URL(request.url).origin;
  return new Response(
    JSON.stringify({
      resource: `${origin}/api/mcp`,
      bearer_methods_supported: ['header', 'query'],
      scopes_supported: ['study:read', 'study:write'],
      resource_documentation: `${origin}/mcp`,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600',
      },
    }
  );
};
