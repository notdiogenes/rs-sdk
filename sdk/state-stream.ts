// Per-WebSocket sequence numbers also distinguish two publications on one game tick.
// Native frames replace whole fields. Keep an independent shallow snapshot because
// the runner may append action acknowledgments to its current frame.
export interface StatePatch {
    base: number;
    changes: Record<string, unknown>;
    removed: string[];
    rows?: RowPatches;
}

export type RowPatches = Record<string, (object | number)[]>;
const rowFields = new Set(['nearbyNpcs', 'nearbyPlayers', 'nearbyLocs', 'groundItems']);
// A transition is valid only for the exact prior array. Tokens avoid retaining
// either previous snapshots or a chain of earlier transitions.
type RowVersion = { partial?: boolean; token: object; from?: object; wire?: (object | number)[] };
const versions = new WeakMap<object[], RowVersion>();

function transition(before: unknown, after: object[], partialRows: boolean) {
    const version = versions.get(after);
    return version?.from && (!version.partial || partialRows) && Array.isArray(before) && versions.get(before)?.token === version.from
        ? version.wire : undefined;
}

// [previous position, changed scalar fields]. Only the native encoder
// computes differences. Never apply untrusted keys to a previous snapshot.
const npcFields = new Set(['distance', 'reachable', 'tileX', 'tileZ', 'x', 'z', 'animId', 'targetIndex',
    'inCombat', 'spotanimId', 'lastCombatTick', 'hp', 'maxHp', 'healthPercent']);
const locFields = new Set(['distance', 'reachable']);

function applyRow(key: string, before: unknown[], entry: unknown[]) {
    const [index, edits] = entry;
    const allowed = key === 'nearbyNpcs' ? npcFields : key === 'nearbyLocs' ? locFields : undefined;
    if (!allowed || entry.length !== 2 || typeof index !== 'number' || !Number.isSafeInteger(index) ||
        index < 0 || index >= before.length || !edits || typeof edits !== 'object' || Array.isArray(edits)) return;
    const base = before[index];
    if (!base || typeof base !== 'object' || Array.isArray(base)) return;
    let changed = false;
    for (const field in edits) {
        if (!allowed.has(field) || !Object.hasOwn(edits, field) || !Object.hasOwn(base, field)) return;
        const value = (edits as Record<string, unknown>)[field];
        if (field === 'reachable' || field === 'inCombat' ? typeof value !== 'boolean' :
            !(value === null && ['hp', 'maxHp', 'healthPercent', 'lastCombatTick'].includes(field)) && !Number.isFinite(value)) return;
        changed = true;
    }
    return changed ? { ...base, ...edits } : undefined;
}

export function expandRows(previous: object, next: object, rows: RowPatches, changes: object, removed: string[],
    forward = false, counts?: { reused: number; changed: number }): boolean {
    if (!rows || typeof rows !== 'object' || Array.isArray(rows)) return false;
    for (const key of Object.keys(rows)) {
        if (!rowFields.has(key) || Object.hasOwn(changes, key) || removed.includes(key)) return false;
        const before = (previous as Record<string, unknown>)[key];
        const wire = rows[key];
        if (!Array.isArray(before) || !Array.isArray(wire)) return false;
        const after = new Array<object>(wire.length);
        let partial = false;
        for (let i = 0; i < wire.length; i++) {
            const entry = wire[i];
            let item: unknown = entry;
            if (typeof entry === 'number') {
                if (!Number.isSafeInteger(entry) || entry < 0 || entry >= before.length) return false;
                item = before[entry];
                if (counts) counts.reused++;
            } else {
                if (Array.isArray(entry)) {
                    partial = true;
                    item = applyRow(key, before, entry);
                }
                if (counts) counts.changed++;
            }
            if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
            after[i] = item;
        }
        (next as Record<string, unknown>)[key] = after;
        if (forward) {
            let prior = versions.get(before);
            if (!prior) versions.set(before, prior = { token: {} });
            versions.set(after, { token: {}, from: prior.token, wire, partial });
        }
    }
    return true;
}

export class StatePublisher {
    constructor(readonly rowPatches = false, readonly partialRows = false) {}
    private sequence = 0;
    private last?: Record<string, unknown>;

    next(state: object, immutable = false):
        | { type: 'state'; state: object; sequence: number; base?: never; changes?: never; removed?: never; rows?: never }
        | (StatePatch & { type: 'state_patch'; sequence?: never; state?: never }) {
        const current: Record<string, unknown> = immutable ? state as Record<string, unknown> : { ...state };
        const last = this.last;
        this.last = current;
        const base = this.sequence++;
        if (!last) return { type: 'state', state, sequence: this.sequence };
        const changes: Record<string, unknown> = Object.create(null);
        const removed: string[] = [];
        let rows: RowPatches | undefined;
        for (const k in current) {
            const value = current[k];
            if (value === last[k] || value === undefined) continue;
            const wire = this.rowPatches && Array.isArray(value) && rowFields.has(k)
                ? transition(last[k], value, this.partialRows) : undefined;
            if (wire) (rows ??= {})[k] = wire;
            else changes[k] = value;
        }
        for (const k in last) if (current[k] === undefined) removed.push(k);
        return { type: 'state_patch', base, changes, removed, ...(rows && { rows }) };
    }
}

export function applyPatch<T extends object>(previous: T | null, sequence: number | undefined, patch: Partial<StatePatch>, forward = false): T | null {
    const { base, changes, removed } = patch;
    if (!previous || !sequence || base !== sequence || !changes || typeof changes !== 'object' ||
        Array.isArray(changes) || !Array.isArray(removed) || !removed.every(k => typeof k === 'string')) return null;
    const next = { ...previous, ...changes };
    if (patch.rows !== undefined && !expandRows(previous, next, patch.rows, changes, removed, forward)) return null;
    for (const field of removed) Reflect.deleteProperty(next, field);
    return next;
}

// Each SDK socket has its own baseline. A missing sequence on a complete
// snapshot is the legacy protocol. An invalid patch must never be published.
export class StateReceiver<T extends object> {
    private sequence?: number;
    private waiting = false;

    reset() {
        this.sequence = undefined;
        this.waiting = false;
    }

    snapshot(sequence?: number) {
        this.sequence = sequence === 1 ? sequence : undefined;
        this.waiting = false;
    }

    patch(previous: T | null, frame: Partial<StatePatch>, resync: () => void): T | null {
        if (this.waiting) return null;
        const state = applyPatch(previous, this.sequence, frame);
        if (!state) {
            this.waiting = true;
            this.sequence = undefined;
            resync();
            return null;
        }
        this.sequence = this.sequence! + 1;
        return state;
    }
}
