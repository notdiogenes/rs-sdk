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
section{width:min(100%,765px);margin:6px auto 0;box-sizing:border-box;border-top:1px solid #344851;padding:8px 0}
.pvp-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px}select{font:inherit;background:#192c34;color:inherit;border:1px solid #415860;border-radius:6px;padding:6px}
#pvp-arm{min-width:66px;font-weight:600;background:#135549}#pvp-arm[aria-pressed=true]{background:#883535;border-color:#ef9a88}
#pvp-status{margin-left:auto;color:#a1e2da}details{margin-top:6px;font-size:13px;color:#bfd0d4}summary{cursor:pointer}
#pvp-decision:not(:empty){margin-top:8px;border-left:3px solid #56c4b1;padding:7px 10px;background:#17292e;color:#d5f7f0;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
#pvp-history{max-height:130px;overflow:auto;line-height:1.6}details p{line-height:1.45;max-width:76ch}
@media(max-width:780px){section{padding-inline:10px}header{gap:6px}#pvp-status{margin-left:0}}
</style>
<main><header><strong>Fleet Desk</strong><span role="status">Loading game…</span><button disabled>Return to VPS</button></header>
<canvas id="canvas" width="765" height="503" tabindex="0"></canvas>
<section aria-label="PvP Assistant">
<div class="pvp-controls"><b>PvP Assistant</b><small id="pvp-build" title="Loaded browser client">Loading client…</small>
<select id="pvp-mode" aria-label="Assistant mode">
<option value="observe">Observe</option><option value="defend">Defend</option><option value="retaliate">Retaliate</option><option value="full">Full Combat</option></select>
<select id="pvp-model" aria-label="Full Combat model" hidden>
<option value="v165" selected>v16.5 · Stride · Frontier</option>
<option value="v164">v16.4 · Stride · Historical</option>
<option value="stride">v15 · Stride · Historical</option>
<option value="v161">v16.1 · Stride · Candidate</option>
<option value="v16">v16 · Stride · Candidate</option>
<option value="switches">v15.3 · Stride · Candidate</option>
<option value="loadout">v15.2 · Stride · Candidate</option>
<option value="guided">v15.1 · Stride · Candidate</option>
<option value="break-contact">v14 · Break Contact</option>
</select>
<small id="pvp-full-hint" hidden>Frontier · Wilderness Escape uses v15 · Deathmatch, Pursuit and Duel Arena use v16.5 · Wilderness needs Auto Retaliate · Turn off autocast</small>
<select id="pvp-settings" aria-label="Fight policy"><option value="escape">Escape · may run deeper</option><option value="deathmatch">Deathmatch</option><option id="pvp-pursuit" value="pursuit" disabled hidden>Pursuit · follow a fleeing opponent</option></select>
<label id="pvp-preference" hidden>Escape safety <select id="pvp-safety" aria-label="Escape safety">
<option value="0">0 · Disengage</option><option value="25">25</option><option value="50" selected>50 · Balanced</option><option value="75">75</option><option value="100">100 · Survive</option></select></label>
<button id="pvp-arm" type="button" aria-pressed="false" disabled>Arm</button>
<output id="pvp-status" aria-live="polite">Off</output></div>
<small><span id="duel-save" role="status">Duel Arena and Wilderness fights save automatically</span> · <a style="color:#91e2c2" href="/bots/activity?view=pvp&amp;op=history" target="_blank" rel="noopener">Fight history</a></small>
<div id="pvp-decision" aria-live="polite" aria-atomic="true"></div>
<details><summary>Type <b>stop</b> in public chat without Enter to disarm · Activity and limits</summary>
<p>Escape safety weights survival against disengagement. In qualification, changing it from 0 to 100 changed commands in 2 of 256 starts and left survival and disengagement counts unchanged.</p>
<p>Full Combat uses your carried gear. It can move, switch gear, eat, pray, use Rapid and dragon dagger specials, cast single-target spells and attack. Keep autocast off.</p>
<p>In the Wilderness, turn on Auto Retaliate. You can arm Full Combat mid-fight. A fresh hit can confirm an opponent you already face. If several players target you, Full Combat keeps your confirmed opponent. Fight History shows target diagnostics and stop reasons. Manually attack or cast a combat spell on a player to select or switch targets. Other attackers cannot take over your selection. Escape can withdraw on mapped surface routes. Deathmatch keeps fighting. With Frontier, choose Pursuit to chase a fleeing opponent after contact. Pursuit can take you deeper into the Wilderness. Full Combat stays armed for the next Wilderness fight. Changing areas ends the encounter. Check logout manually.</p>
<p>In the Duel Arena, Full Combat uses Deathmatch. Native Auto Retaliate is optional there. One player must open manually after FIGHT! Arm again for each match. The three support modes check the marked player's recent facing direction, respect No food and No prayer, and leave movement to you in duels.</p>
<p>Observe previews decisions. Defend uses carried food and protection prayers. Retaliate adds combat prayers and relies on in-game Auto Retaliate for all attacks. In the Wilderness, Retaliate with Escape can run if supplies are low or your weapon is unrecognized. On the mapped level 22 lane it can turn east through level 23. On the level 30 lane it can turn west. Check logout yourself when you break contact. The assistant never logs you out. Retaliate with Deathmatch and Defend leave movement to you. Retaliate checks single-target autocasts such as Wind Bolt against your staff, spellbook, Magic level and runes. Use Defend for area spells or manual casting.</p>
<p>Equipped gear suggests a style. A visible cast, attack animation or incoming projectile can override it. Selected shows a choice. Active confirms the prayer in game.</p>
<p>Stop ends helper requests. Your in-game settings, active prayers and queued movement or attacks stay under game control. The last 30 decisions stay in this window.</p>
<button type="button" id="pvp-save-trace" hidden>Download decision trace</button>
<ol id="pvp-history" aria-label="Recent assistant decisions"></ol></details></section></main>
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
