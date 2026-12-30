// Per-WebSocket sequence numbers also distinguish two publications on one game tick.
// Native frames replace whole fields. Keep an independent shallow snapshot because
// the runner may append action acknowledgments to its current frame.
export interface StatePatch {
    base: number;
    changes: Record<string, unknown>;
    removed: string[];
    rows?: RowPatches;
    chatTail?: ChatTail;
}

type ChatTail = [number, object[]];
type WireCollections = { nearbyPlayers?: object[]; gameMessages?: object[] };

function validChat(entry: unknown) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    const m = entry as Record<string, unknown>;
    return typeof m.text === 'string' && typeof m.sender === 'string' && typeof m.fromSelf === 'boolean' &&
        Number.isSafeInteger(m.tick) && Number.isSafeInteger(m.type) &&
        (m.observationId === undefined || Number.isSafeInteger(m.observationId));
}

export type RowPatches = Record<string, (object | number)[]>;
const rowFields = new Set(['nearbyNpcs', 'nearbyPlayers', 'nearbyLocs', 'groundItems']);
// A transition is valid only for the exact prior array. Tokens avoid retaining
// either previous snapshots or a chain of earlier transitions.
type RowVersion = { tail?: ChatTail; partial?: boolean; token: object; from?: object; wire?: (object | number)[] };
const versions = new WeakMap<object[], RowVersion>();

function transition(before: unknown, after: object[]) {
    const version = versions.get(after);
    return version?.from && Array.isArray(before) && versions.get(before)?.token === version.from
        ? version : undefined;
}

// [previous position, changed scalar fields]. Only the native encoder
// computes differences. Never apply untrusted keys to a previous snapshot.
const npcFields = new Set(['distance', 'reachable', 'tileX', 'tileZ', 'x', 'z', 'animId', 'targetIndex',
    'inCombat', 'spotanimId', 'lastCombatTick', 'hp', 'maxHp', 'healthPercent']);
const locFields = new Set(['distance', 'reachable']);

function remember(before: object[], after: object[], edit: Pick<RowVersion, 'tail' | 'wire' | 'partial'>) {
    let prior = versions.get(before);
    if (!prior) versions.set(before, prior = { token: {} });
    versions.set(after, { token: {}, from: prior.token, ...edit });
}

export function expandChat(previous: object, next: object, tail: ChatTail, changes: object, removed: string[], forward = false) {
    const before = (previous as WireCollections).gameMessages;
    if (!Array.isArray(tail) || tail.length !== 2 || !Number.isSafeInteger(tail[0]) || tail[0] < 1 ||
        !Array.isArray(before) || tail[0] > before.length || !Array.isArray(tail[1]) ||
        tail[0] + tail[1].length > 50 || Object.hasOwn(changes, 'gameMessages') || removed.includes('gameMessages') ||
        !tail[1].every(validChat)) return false;
    const after = before.slice(-tail[0]).concat(tail[1]);
    (next as WireCollections).gameMessages = after;
    if (forward) remember(before, after, { tail });
    return true;
}

const playerNumbers = new Set(['x', 'z', 'distance', 'combatTargetIndex', 'animId', 'spotanimId', 'hp', 'maxHp']);

function applyRow(key: string, before: unknown[], entry: unknown[]) {
    const [index, edits] = entry;
    const allowed = key === 'nearbyNpcs' ? npcFields : key === 'nearbyLocs' ? locFields : undefined;
    if (entry.length !== 2 || typeof index !== 'number' || !Number.isSafeInteger(index) ||
        index < 0 || index >= before.length || !edits || typeof edits !== 'object' || Array.isArray(edits)) return;
    const base = before[index];
    if (!base || typeof base !== 'object' || Array.isArray(base)) return;
    let changed = false;
    for (const field in edits) {
        if (!Object.hasOwn(edits, field) || !Object.hasOwn(base, field)) return;
        const value = (edits as Record<string, unknown>)[field];
        if (key === 'nearbyPlayers') {
            if (field === 'inCombat' || field === 'reachable') {
                if (typeof value !== 'boolean') return;
            } else if (field === 'combatTargetType') {
                if (value !== 'none' && value !== 'npc' && value !== 'player') return;
            } else if (!playerNumbers.has(field) || (!Number.isSafeInteger(value) &&
                !(value === null && (field === 'hp' || field === 'maxHp')))) return;
        } else {
            if (!allowed?.has(field)) return;
            if (field === 'reachable' || field === 'inCombat' ? typeof value !== 'boolean' :
                !(value === null && ['hp', 'maxHp', 'healthPercent', 'lastCombatTick'].includes(field)) && !Number.isFinite(value)) return;
        }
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
        if (forward) remember(before, after, { wire, partial });
    }
    return true;
}

export class StatePublisher {
    constructor(readonly rowPatches = false, readonly partialRows = false, readonly compactV1 = false) {}

    restart() {
        return new StatePublisher(this.rowPatches, this.partialRows, this.compactV1);
    }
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
        let chatTail: ChatTail | undefined;
        for (const k in current) {
            const value = current[k];
            if (value === last[k] || value === undefined) continue;
            if (this.compactV1 && k === 'gameMessages' && Array.isArray(value)) {
                chatTail = transition(last[k], value)?.tail;
                if (chatTail) continue;
            }
            const edit = this.rowPatches && Array.isArray(value) && rowFields.has(k)
                ? transition(last[k], value) : undefined;
            let wire = edit?.wire;
            if (wire && edit?.partial) {
                if (k === 'nearbyPlayers') {
                    // Older row readers can still reuse unchanged positions.
                    if (!this.compactV1) wire = wire.map((item, i) => Array.isArray(item) ? (value as object[])[i]! : item);
                } else if (!this.partialRows) wire = undefined;
            }
            if (wire) (rows ??= {})[k] = wire;
            else changes[k] = value;
        }
        for (const k in last) if (current[k] === undefined) removed.push(k);
        return { type: 'state_patch', base, changes, removed, ...(rows && { rows }), ...(chatTail && { chatTail }) };
    }
}

export function applyPatch<T extends object>(previous: T | null, sequence: number | undefined,
    patch: Partial<StatePatch>, forward = false, source: object | null = previous): T | null {
    const { base, changes, removed } = patch;
    if (!previous || !source || !sequence || base !== sequence || !changes || typeof changes !== 'object' ||
        Array.isArray(changes) || !Array.isArray(removed) || !removed.every(k => typeof k === 'string')) return null;
    const next = { ...previous, ...changes };
    if (patch.chatTail !== undefined && !expandChat(source, next, patch.chatTail, changes, removed, forward)) return null;
    if (patch.rows !== undefined && !expandRows(source, next, patch.rows, changes, removed, forward)) return null;
    for (const field of removed) Reflect.deleteProperty(next, field);
    return next;
}

// Each SDK socket has its own baseline. A missing sequence on a complete
// snapshot is the legacy protocol. An invalid patch must never be published.
export class StateReceiver<T extends object> {
    private sequence?: number;
    private waiting = false;
    // Keep the two flat wire collections separate from mutable SDK views.
    // Filtering chat changes tail offsets and coordinate aliases can go stale.
    private raw?: WireCollections;

    private expose(state: T, key: keyof WireCollections) {
        const fields = state as WireCollections;
        const rows = fields[key];
        if (!Array.isArray(rows)) {
            delete this.raw![key];
            return;
        }
        this.raw![key] = rows;
        fields[key] = rows.map(row => ({ ...row }));
    }

    reset() {
        this.raw = undefined;
        this.sequence = undefined;
        this.waiting = false;
    }

    snapshot(sequence?: number, state?: T) {
        this.raw = undefined;
        if (sequence === 1 && state) {
            this.raw = {};
            this.expose(state, 'nearbyPlayers');
            this.expose(state, 'gameMessages');
        }
        this.sequence = sequence === 1 ? sequence : undefined;
        this.waiting = false;
    }

    patch(previous: T | null, frame: Partial<StatePatch>, resync: () => void): T | null {
        if (this.waiting) return null;
        const source = this.raw && (frame.rows?.nearbyPlayers || frame.chatTail)
            ? { ...previous, ...this.raw } : previous;
        const state = applyPatch(previous, this.sequence, frame, false, source);
        if (!state) {
            this.waiting = true;
            this.sequence = undefined;
            resync();
            return null;
        }
        if (this.raw) {
            if (frame.rows?.nearbyPlayers || Object.hasOwn(frame.changes!, 'nearbyPlayers') || frame.removed!.includes('nearbyPlayers'))
                this.expose(state, 'nearbyPlayers');
            if (frame.chatTail || Object.hasOwn(frame.changes!, 'gameMessages') || frame.removed!.includes('gameMessages'))
                this.expose(state, 'gameMessages');
        }
        this.sequence = this.sequence! + 1;
        return state;
    }
}
