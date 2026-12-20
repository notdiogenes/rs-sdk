import { hostedBotName } from './hosted-bot';
import type { BrowserRequest } from './dashboard-browser-runtime';

export type BrowserService = {
    request(bot: string, session: string, data: BrowserRequest): Promise<unknown>;
    module(file: string): Promise<string>;
};

const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fleet Desk</title>
<style>
body{margin:0;background:#10171c;color:#f1f5f8;font:14px system-ui;display:grid;justify-items:center}
main{width:min(100%,900px)}header{display:flex;align-items:center;gap:16px;padding:12px}
span{color:#a9c5c5;flex:1}button{color:inherit;background:#20373c;border:1px solid #49666b;border-radius:6px;padding:8px 12px;cursor:pointer}
canvas{display:block;margin:auto;width:min(100%,765px);height:auto;outline:none}button:disabled{opacity:.5}
</style>
<main><header><strong>Fleet Desk</strong><span role="status">Loading game…</span><button disabled>Return to VPS</button></header>
<canvas id="canvas" width="765" height="503" tabindex="0"></canvas></main>
<script type="module" src="/bots/activity?view=browser&amp;file=game"></script></html>`;

export async function handleBrowser(request: Request, session: string | undefined, service?: BrowserService,
    origin = 'https://rs-sdk.maxbittker.com') {
    const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin', ...(session && { 'Set-Cookie': session }) };
    const error = (message: string, status: number) => Response.json({ error: message }, { status, headers });
    if (!session) return error('Sign in to Fleet Desk first.', 401);
    if (!service) return error('The browser runtime is unavailable.', 503);
    const params = new URL(request.url).searchParams;
    const bot = params.get('bot');
    if (request.method === 'POST') {
        if (!bot || !hostedBotName.test(bot)) return error('Choose a bot.', 400);
        if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return error('Expected JSON.', 415);
        const body = await request.json().catch(() => null);
        if (!['ticket','claim','pulse','return','refresh'].includes(body?.action) ||
            (body.key !== undefined && !/^[a-f0-9]{64}$/.test(body.key))) return error('Invalid browser action.', 400);
        try {
            const data = await service.request(bot, session, { action: body.action, key: body.key, ready: body.ready === true });
            return Response.json(data, { headers });
        } catch (failure) {
            return failure instanceof Error && failure.name === 'PlanEditConflict'
                ? error(failure.message, 409) : error('Could not switch the game client. Check Fleet Desk.', 503);
        }
    }
    if (request.method !== 'GET') return error('Use GET or POST.', 405);
    const file = params.get('file');
    if (file === 'game' || file === 'worker' || file === 'midi') {
        const bundle = await service.module(file);
        return new Response(file === 'midi' ? Buffer.from(bundle, 'base64') : bundle, { headers: { ...headers,
            'Content-Type': file === 'midi' ? 'application/wasm' : 'text/javascript' } });
    }
    const asset = params.get('asset');
    if (asset) {
        if (!/^(?:crc|client\/SCC1_Florestan\.sf2|(?:title|config|interface|media|textures|wordenc|sounds|versionlist)-?\d{1,10})$/.test(asset))
            return error('Unknown game asset.', 404);
        const response = await fetch(origin + '/' + asset, { redirect: 'error', signal: AbortSignal.timeout(15000) });
        if (!response.ok) return error('Game file unavailable.', 502);
        return new Response(response.body, { headers: { ...headers, 'Content-Type': 'application/octet-stream' } });
    }
    if (!bot || !hostedBotName.test(bot)) return error('Choose a bot.', 400);
    const socket = origin.replace(/^http/, 'ws');
    return new Response(html, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'unsafe-inline'; connect-src 'self' ${socket}; img-src data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'` } });
}
