// A one-use offer to the authenticated embedded gateway. Keep the socket
// as the ordering and backpressure boundary for state, actions and replies.
type Stage = (frame: object) => string | undefined;
const pending = new Map<string, { username: string; stage: Stage }>();

export function offerLocalFrames(username: string) {
    const token = crypto.randomUUID();
    let next = 0;
    let closed = false;
    const frames = new Map<string, object>();
    pending.set(token, {
        username,
        stage(frame) {
            if (closed || frames.size >= 8) return;
            // SDK aliases, listeners and filters may mutate a delivered row.
            // Neither the publisher's baseline nor another reader may see it.
            const id = '@' + ++next;
            try { frames.set(id, structuredClone(frame)); }
            catch { return; }
            return id;
        },
    });
    return {
        token,
        take(id: string) {
            const frame = frames.get(id);
            frames.delete(id);
            return frame;
        },
        close() {
            closed = true;
            pending.delete(token);
            frames.clear();
        },
    };
}

// Call only after the socket is authenticated for this username. No client
// label or token can establish a gateway session or select another account.
export function claimLocalFrames(username: string, token?: string): Stage | undefined {
    if (!token) return;
    const offer = pending.get(token);
    if (!offer || offer.username !== username) return;
    pending.delete(token);
    return offer.stage;
}
