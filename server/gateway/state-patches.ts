// Per-WebSocket sequence numbers also distinguish two publications on one game tick.
// Native frames replace whole fields. Keep an independent shallow snapshot because
// the runner may append action acknowledgments to its current frame.
export interface StatePatch {
    base: number;
    changes: Record<string, unknown>;
    removed: string[];
}

export class StatePublisher {
    private sequence = 0;
    private last?: Record<string, unknown>;

    next(state: object) {
        const current: Record<string, unknown> = { ...state };
        const last = this.last;
        this.last = current;
        const base = this.sequence++;
        if (!last) return { type: 'state', state, sequence: this.sequence };
        const changes: Record<string, unknown> = Object.create(null);
        const removed: string[] = [];
        for (const k in current) {
            if (current[k] !== last[k] && current[k] !== undefined) changes[k] = current[k];
        }
        for (const k in last) if (current[k] === undefined) removed.push(k);
        return { type: 'state_patch', base, changes, removed };
    }
}

export function applyPatch<T extends object>(previous: T | null, sequence: number | undefined, patch: Partial<StatePatch>): T | null {
    const { base, changes, removed } = patch;
    if (!previous || !sequence || base !== sequence || !changes || typeof changes !== 'object' ||
        Array.isArray(changes) || !Array.isArray(removed) || !removed.every(k => typeof k === 'string')) return null;
    const next = { ...previous, ...changes };
    for (const field of removed) Reflect.deleteProperty(next, field);
    return next;
}
