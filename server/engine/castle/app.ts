import World from '#/engine/World.js';
import Environment from '#/util/Environment.js';
import WSClientSocket from '#/server/ws/WSClientSocket.js';
import { handleCacheEndpoints, handleClientPage } from '#/web/pages/client.js';
import { websocketHandlers, type WebSocketData } from '#/web/websocket.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import { enterLobby } from './arena.js';

const load = PlayerLoading.load;
PlayerLoading.load = (name, save, client) => {
    const player = load(name, save, client);
    if (save.data.length < 2) enterLobby(player);
    return player;
};

await World.start();
const assets = new Set(['client.js', 'ondemandworker.js']);
Bun.serve<WebSocketData>({
    hostname: '127.0.0.1',
    port: Environment.WEB_PORT,
    websocket: { ...websocketHandlers, perMessageDeflate: false },
    async fetch(req, server) {
        const url = new URL(req.url);
        const path = url.pathname;
        if (path === '/' && req.headers.get('upgrade')?.toLowerCase() === 'websocket') {
            if (server.upgrade(req, { data: { client: new WSClientSocket(), remoteAddress: server.requestIP(req)?.address ?? '127.0.0.1' } })) return;
            return new Response(null, { status: 400 });
        }
        if (path === '/' || path === '/vanilla' || path === '/rs2.cgi') {
            url.pathname = '/vanilla';
            return (await handleClientPage(url))!;
        }
        if (path.startsWith('/client/') && assets.has(path.slice(8))) return new Response(Bun.file('.' + path));
        if (/^\/(crc|title|config|interface|media|versionlist|textures|wordenc|sounds)/.test(path)) {
            const response = handleCacheEndpoints(url);
            if (response) return response;
        }
        return new Response(null, { status: 404 });
    }
});
process.on('SIGINT', () => World.rebootTimer(0));
process.on('SIGTERM', () => World.rebootTimer(0));
export { World as world };
