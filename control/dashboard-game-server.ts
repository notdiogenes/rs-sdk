const gameHost = 'rs-sdk.maxbittker.com';

export function watchGameServer() {
    let world: { tick: number; at: number } | undefined;
    let worldStatus = 'waiting';
    let unsupportedUntil = 0;

    function sampleWorld() {
        const socket = new WebSocket(`wss://${gameHost}/worldfeed`);
        let received = false;
        const deadline = setTimeout(() => socket.close(), 4_000);
        deadline.unref();
        socket.addEventListener('message', event => {
            if (typeof event.data !== 'string' || event.data.length > 8192) return;
            try {
                const frame = JSON.parse(event.data);
                if (frame.t === 'hello' && Number.isSafeInteger(frame.tick)) {
                    world = { tick: frame.tick, at: Date.now() };
                    worldStatus = 'sampled';
                    received = true;
                    socket.close();
                }
            } catch { /* Ignore unrelated feed records. */ }
        });
        socket.addEventListener('error', () => socket.close());
        socket.addEventListener('close', () => {
            if (!received) worldStatus = 'unavailable';
            clearTimeout(deadline);
            setTimeout(sampleWorld, 10_000).unref();
        }, { once: true });
    }

    async function sample(probe: string) {
        const at = Date.now();
        if (at < unsupportedUntil) return { status: 'endpoint unavailable', at };
        try {
            const response = await fetch(`https://${gameHost}/game-packet-probe`, {
                headers: { 'X-RS-Game-Probe': probe }, cache: 'no-store',
                redirect: 'error', signal: AbortSignal.timeout(4_000),
            });
            const data = await response.json().catch(() => null);
            if (response.status === 404 && data?.version !== 1) {
                unsupportedUntil = at + 60_000;
                return { status: 'endpoint unavailable', at };
            }
            if (!response.ok) return { status: data?.version === 1 ? 'unknown session' : `HTTP ${response.status}`, at };
            if (data?.version !== 1 || !Number.isSafeInteger(data.sampledAt) || !Number.isSafeInteger(data.tick) ||
                ![data.attempted, data.accepted, data.queued, data.dropped].every(Number.isSafeInteger)) {
                return { status: 'invalid response', at };
            }
            const { sampledAt, tick, attempted, accepted, queued, dropped, lastAcceptedAt, closedAt } = data;
            return { status: 'sampled', at, sampledAt, tick, attempted, accepted, queued, dropped,
                lastAcceptedAt: Number.isSafeInteger(lastAcceptedAt) ? lastAcceptedAt : null,
                closedAt: Number.isSafeInteger(closedAt) ? closedAt : null };
        } catch {
            return { status: 'request failed', at };
        }
    }

    sampleWorld();
    return { world: () => ({ status: worldStatus, ...world }), sample };
}

export type DashboardGameServer = ReturnType<typeof watchGameServer>;
