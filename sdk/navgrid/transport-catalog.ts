import { createHash } from 'node:crypto';
import type { Portal } from './levels';
import { locDims, locForceApproach } from './locmeta';

export type ToolkitTransport = Portal & { id: string; transportVersion: string; cite?: string };

type CatalogEntry = { definition: string; portal: ToolkitTransport };
export type ToolkitTransportCatalog = {
    portals: readonly ToolkitTransport[];
    entries: ReadonlyMap<string, CatalogEntry>;
};

type Check = (value: unknown) => boolean;
type Fields = Record<string, Check>;
const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const upTo = (max: number): Check => value => integer(value) && value <= max;
const coordinate = upTo(0x3fff);
const plane = upTo(3);
const op = (value: unknown) => integer(value) && value >= 1 && value <= 5;
const string = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const id = (value: unknown) => string(value) && /^[a-z0-9_-]+$/i.test(value);
const boolean = (value: unknown): value is boolean => typeof value === 'boolean';
const matches = (value: unknown, ...choices: string[]) => typeof value === 'string' && choices.includes(value);
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function fields(value: unknown, required: Fields, optional: Fields = {}) {
    return record(value) && Object.entries(required).every(([key, check]) => Object.hasOwn(value, key) && check(value[key])) &&
        Object.entries(value).every(([key, entry]) => Object.hasOwn(required, key) ||
            (Object.hasOwn(optional, key) && optional[key]!(entry)));
}

function list(check: Check): Check {
    return value => Array.isArray(value) && Array.from(value).every(check);
}

function regex(value: unknown) {
    if (!string(value)) return false;
    try { new RegExp(value, 'i'); return true; }
    catch { return false; }
}

const point: Fields = { x: coordinate, z: coordinate };
const tile = (value: unknown) => fields(value, point);
const destination = (value: unknown) => fields(value, { ...point, level: plane });
const choices = list(regex);
const messages = list(string);
const itemIds = list(integer);

function requirements(value: unknown) {
    return fields(value, {}, {
        items: itemIds, worn: itemIds, anyItems: itemIds, coins: integer, coinFare: value => value === 'shilo-cart',
        stats: stats => record(stats) && Object.entries(stats).every(([name, level]) => string(name) && integer(level)),
        axe: boolean, slash: boolean, wilderness: boolean, members: boolean,
        quests: list(string), questsStarted: list(string), banned: banned => banned === 'entrana',
    });
}

function transportAction(value: unknown) {
    if (!record(value)) return false;
    const kind = { kind: (candidate: unknown) => candidate === value.kind };
    switch (value.kind) {
        case 'useitem': return fields(value, { ...kind, obj: integer });
        case 'oploc': return fields(value, { ...kind, choose: choices });
        case 'walkafter': return fields(value, { ...kind, doneMsgs: messages }, { knife: integer });
        case 'npc': return Object.hasOwn(value, 'ifModal') === Object.hasOwn(value, 'ifButton') && fields(value, {
            ...kind, npc: integer, npcOp: op, then: then => matches(then, 'land', 'oploc'),
        }, { choose: choices, doneMsgs: messages, doneDialogs: messages, probeAdmission: boolean, admissionRefusal: messages, doneItem: integer, ifModal: integer, ifButton: integer });
        case 'chain': return fields(value, {
            ...kind, steps: steps => Array.isArray(steps) && steps.length > 0 && list(step => fields(step,
                { ...point, from: tile, locId: integer }, { op }))(steps),
        }, { choose: choices });
        default: return false;
    }
}

function transportRow(value: unknown): value is Omit<ToolkitTransport, 'transportVersion'> {
    if (record(value) && value.retryOnRespawn === true) {
        if (!value.stand || !value.locId || value.action || value.altLocId || value.trust === 'estimate') return false;
        if (record(value.req) && (value.req.coins || value.req.coinFare)) return false;
    }
    return fields(value, { id, ...point, level: plane, dest: destination }, {
        locId: integer, altLocId: integer, op, trust: trust => matches(trust, 'exact', 'estimate'),
        angle: upTo(3), shape: upTo(22), stand: tile, retryOnRespawn: boolean, action: transportAction, req: requirements,
        phase: integer, travel: boolean, cost: cost => typeof cost === 'number' && Number.isFinite(cost) && cost >= 0,
        label: string, cite: string, risk: string,
    });
}

function immutableJson(value: unknown): unknown {
    if (Array.isArray(value)) return Object.freeze(value.map(immutableJson));
    if (!record(value)) return value;
    return Object.freeze(Object.fromEntries(Object.keys(value).sort().map(key => [key, immutableJson(value[key])])));
}

function fingerprint(value: object) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function prepareToolkitTransportCatalog(raw: unknown, previous?: ToolkitTransportCatalog): ToolkitTransportCatalog {
    if (!Array.isArray(raw)) throw new Error('Expected a toolkit transport array');
    const entries = new Map<string, CatalogEntry>();
    const portals: ToolkitTransport[] = [];
    let unchanged = previous?.portals.length === raw.length;
    for (const [index, row] of raw.entries()) {
        if (!transportRow(row)) {
            throw new Error(`Invalid toolkit transport at row ${index + 1}${record(row) && string(row.id) ? ` (${row.id})` : ''}`);
        }
        if (entries.has(row.id)) throw new Error(`Duplicate toolkit transport ID ${row.id}`);
        const canonical = immutableJson({ ...row, trust: row.trust ?? 'exact' }) as typeof row;
        const definition = fingerprint(canonical);
        const before = previous?.entries.get(row.id);
        let entry: CatalogEntry;
        if (before?.definition === definition) entry = before;
        else {
            // Cosmetic and scoring changes affect future searches without invalidating a usable issued transition.
            const { cite, label, risk, cost, ...execution } = canonical;
            entry = { definition, portal: Object.freeze({ ...canonical,
                dims: Object.freeze({ ...locDims(row.locId) }), forceApproach: locForceApproach(row.locId),
                transportVersion: fingerprint(execution),
            }) };
        }
        entries.set(row.id, entry);
        portals.push(entry.portal);
        unchanged &&= previous?.portals[index] === entry.portal;
    }
    return unchanged && previous ? previous : { entries, portals: Object.freeze(portals) };
}
