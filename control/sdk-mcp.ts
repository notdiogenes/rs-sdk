import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type Tool } from '@modelcontextprotocol/sdk/types.js';

const string = { type: 'string' };
const run = { session: string, requestId: string, timeoutMs: { type: 'integer', minimum: 100, maximum: 300000 } };
function tool(name: string, description: string, properties: Record<string, object> = {},
    required: string[] = [], readOnlyHint = false): Tool {
    return { name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false },
        annotations: { readOnlyHint, openWorldHint: true } };
}
const tools = [
    tool('sdk_bots', 'List authorized characters and local reservations.', {}, [], true),
    tool('sdk_methods', 'List permitted SDK methods and positional arguments and return types by character.', {}, [], true),
    tool('sdk_connect', 'Attach to a free live game client. Returns session. Never launches a client.',
        { bot: string }, ['bot']),
    tool('sdk_call', 'Run one permitted method with positional JSON args. Supply a unique requestId and poll sdk_run.',
        { ...run, method: string, args: { type: 'array', items: {} } }, ['session', 'requestId', 'method']),
    tool('sdk_execute', 'Run a temporary TypeScript function body with bot, sdk, console and JSON args. Await actions sequentially. Poll sdk_run.',
        { ...run, code: string, args: {} }, ['session', 'requestId', 'code']),
    tool('sdk_run', 'Read status, logs, error and result for a run.', { id: string }, ['id'], true),
    tool('sdk_cancel', 'Stop further actions for a run. Already sent game actions can complete.', { id: string }, ['id']),
    tool('sdk_disconnect', 'Cancel the active run and release a character without logging it out.', { session: string }, ['session']),
];

export async function handleMcp(request: Request,
    route: (verb: string, path: string, body: Record<string, unknown>) => Promise<Response>) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    const server = new Server({ name: 'rs-sdk', version: '1.0.0' }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
        const spec = tools.find(t => t.name === params.name);
        const input = params.arguments ?? {};
        if (!spec) throw Error('Unknown SDK tool');
        const path = params.name === 'sdk_run' || params.name === 'sdk_cancel'
            ? '/runs/' + encodeURIComponent(String(input.id)) + (params.name === 'sdk_cancel' ? '/cancel' : '')
            : '/' + params.name.slice(4);
        const response = await route(spec.annotations?.readOnlyHint ? 'GET' : 'POST', path, input);
        return { content: [{ type: 'text' as const, text: await response.text() }], isError: !response.ok };
    });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    try {
        await server.connect(transport);
        const response = await transport.handleRequest(request);
        response.headers.set('Cache-Control', 'no-store');
        return response;
    } finally { await server.close(); }
}
