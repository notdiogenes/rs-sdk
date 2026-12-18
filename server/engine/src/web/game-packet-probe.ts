// Opt-in, unguessable session IDs. Samples contain no account, address or payload.
type SendSample = {
    attempted: number;
    accepted: number;
    queued: number;
    dropped: number;
    lastAcceptedAt: number | null;
    closedAt: number | null;
};

const probes = new Map<string, SendSample>();
const retentionMs = 15 * 60_000;

export function startGamePacketProbe(key: string | null): SendSample | undefined {
    if (!key || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key)) return;
    const cutoff = Date.now() - retentionMs;
    for (const [id, sample] of probes) {
        if (sample.closedAt !== null && sample.closedAt < cutoff) probes.delete(id);
    }
    if (probes.size >= 1024 || probes.has(key)) return;
    const sample = { attempted: 0, accepted: 0, queued: 0, dropped: 0, lastAcceptedAt: null, closedAt: null };
    probes.set(key, sample);
    return sample;
}

export function observeGamePacketSend(sample: SendSample, result: number | void): void {
    sample.attempted++;
    if (result === 0) sample.dropped++;
    else if (result === -1) sample.queued++;
    else if (typeof result === 'number' && result > 0) {
        sample.accepted++;
        sample.lastAcceptedAt = Date.now();
    }
}

export function readGamePacketProbe(key: string | null, tick: number): Response {
    const headers = { 'Cache-Control': 'no-store' };
    const sample = key && probes.get(key);
    if (!sample || sample.closedAt !== null && Date.now() - sample.closedAt > retentionMs) {
        return Response.json({ version: 1, status: 'unknown-session' }, { status: 404, headers });
    }
    return Response.json({ version: 1, sampledAt: Date.now(), tick, ...sample }, { headers });
}
