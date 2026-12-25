import { AsyncLocalStorage } from 'node:async_hooks';
import { gameplayNow, throwIfExecutionAborted } from './execution-context';
import type { BotSDK } from './index';
import type { Coord, Portal } from './navgrid/levels';
import transports from './navgrid/transports.json';
import type { ActionResult, BotAction, BotWorldState } from './types';

type Obstacle = Coord & { locId?: number; altLocId?: number; label?: string };
type Check = (state: BotWorldState) => boolean;
interface Crossing {
    from: Coord;
    obstacle: Obstacle;
    landed: Check;
    usable?: Check;
    cleared?: Check;
    walkThrough?: (ready: () => boolean) => Promise<ActionResult>;
    send: (ready: () => boolean) => Promise<ActionResult>;
    report?: (message: string) => void;
    timeout?: number;
    handleDialogue?: boolean;
    useItem?: number;
}

// Only the outermost operation knows what constitutes a landing. Raw sends
// inside that operation must never run an independent retry loop.
const crossing = new AsyncLocalStorage<BotSDK>();
export function singleObjectOperation<T>(sdk: BotSDK, run: () => T): T {
    return crossing.run(sdk, run);
}
// Quest controllers can observe an intermediate journal checkpoint that the
// general pathfinder cannot see. Scope that proof to one explicit edge, one
// quest and one player life; do not advertise completion to the route planner.
const verifiedQuestCrossing = new AsyncLocalStorage<{ sdk: BotSDK; edgeId: string; quest: string; life: number | undefined }>();
export function withVerifiedQuestCrossing<T>(sdk: BotSDK, edgeId: string, quest: string, run: () => T): T {
    const player = sdk.getState()?.player;
    if (!player || player.isDead) throw new Error('Cannot authorize a quest crossing without a living player.');
    return verifiedQuestCrossing.run({ sdk, edgeId, quest, life: player.lifeId }, run);
}
const at = (s: BotWorldState, p: Coord) => s.player?.level === p.level &&
    s.player.worldX === p.x && s.player.worldZ === p.z;
const idle = (s: BotWorldState) => (s.player?.animId ?? -1) === -1;
const ui = (s: BotWorldState) => s.dialog?.isOpen || s.modalOpen || s.interface?.isOpen || s.bank?.isOpen || s.shop?.isOpen;
const retryable = new Set(['busy', 'invalid_target', 'target_not_found', 'client_rejected', 'obstacle_missing']);
const fail = (message: string, reason = 'unconfirmed_transition'): ActionResult => ({ success: false, message, reason });
const done: ActionResult = { success: true, message: 'Crossing confirmed.', phase: 'completion' };

export async function crossObstacle(sdk: BotSDK, options: Crossing): Promise<ActionResult> {
    const { from, obstacle: loc, landed, usable, cleared, send } = options;
    const label = loc.label ?? 'obstacle at (' + loc.x + ', ' + loc.z + ')';
    const start = sdk.getState();
    if (!start?.player || !at(start, from)) return fail('Crossing approach changed.');
    const life = start.player.lifeId;
    const count = (s: BotWorldState) => s.inventory.reduce((sum, item) =>
        sum + (item.id === options.useItem ? item.count : 0), 0);
    const quantity = options.useItem === undefined ? 0 : count(start);
    const unchanged = (s: BotWorldState) => options.useItem === undefined || (quantity > 0 && count(s) === quantity);
    const active = (s: BotWorldState | null): s is BotWorldState => !!s?.player && s.inGame !== false &&
        !s.player.isDead && s.player.lifeId === life;
    const visible = (s: BotWorldState) => s.nearbyLocs?.some(o => o.level === loc.level && o.x === loc.x && o.z === loc.z &&
        (loc.locId === undefined || o.id === loc.locId || o.id === loc.altLocId));
    const timeout = options.timeout ?? 12_000;
    let deadline = gameplayNow(sdk) + timeout;
    let sentAt: number | undefined;
    let missing = false;
    let inTransit = false;
    let walking = false;
    let previous = visible(start);
    let accepted = false;
    const ready = () => {
        throwIfExecutionAborted();
        const s = sdk.getState();
        return active(s) && unchanged(s) && at(s, from) && !landed(s) && !cleared?.(s) && (!usable || usable(s)) &&
            (sentAt === undefined || (idle(s) && !ui(s)));
    };
    for (;;) {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!active(s)) return fail('Player changed during ' + label + '.');
        if (landed(s)) return done;
        const tick = s.tick;
        if (accepted && options.handleDialogue && ui(s)) return { success: true, message: 'Continue crossing dialogue.', reason: 'dialogue' };
        if (gameplayNow(sdk) >= deadline) break;
        if (!at(s, from) || !unchanged(s)) inTransit = true;
        // An animation can move the player through intermediate tiles. Observe
        // the landing, but never click from the other side or after a fall.
        if (!inTransit) {
            if (usable && !usable(s)) return fail('Requirements changed for ' + label + '.', 'portal_unavailable');
            const present = visible(s);
            if (previous !== present) deadline = gameplayNow(sdk) + timeout;
            previous = present;
            if (!present && sentAt !== undefined) missing = true;
            // A cut can announce success before the server removes the blocker.
            if (present) walking = false;
            if (options.walkThrough && !present && idle(s) && (missing || cleared?.(s)) && (!walking || tick - sentAt! >= 6)) {
                const walk = await options.walkThrough(() => {
                    const now = sdk.getState();
                    return active(now) && at(now, from) && !visible(now) && idle(now) && !ui(now) && (!usable || usable(now));
                });
                if (!walk.success && walk.reason !== 'busy') return walk;
                walking = true;
                sentAt = tick;
                if (walk.success) continue;
            }
            // A disappearance followed by a respawn is enough to try again.
            // If both fell between snapshots, leave a full swing and result
            // window before trying again from an unchanged, idle approach.
            // Item-on-object operations may consume a key or rope. Require
            // a refusal or a respawn, never repeat solely on elapsed time.
            const stalled = options.useItem === undefined && sentAt !== undefined && tick - sentAt >= 6;
            const retry = idle(s) && !ui(s) && ((missing && present) || stalled);
            if (!walking && !cleared?.(s) && (sentAt === undefined || retry)) {
                if (sentAt !== undefined) options.report?.('Retrying ' + label + ' on tick ' + s.tick + '.');
                const result = await crossing.run(sdk, () => send(ready));
                throwIfExecutionAborted();
                const now = sdk.getState();
                if (!active(now)) return fail('Player changed during ' + label + '.');
                if (landed(now)) return done;
                if (!result.success && !retryable.has(result.reason ?? '')) return result;
                accepted ||= result.success;
                missing = !result.success;
                sentAt = now.tick;
                if (now.tick !== tick || !at(now, from) || (accepted && options.handleDialogue && ui(now))) continue;
            }
        }
        const left = deadline - gameplayNow(sdk);
        if (left <= 0) break;
        try {
            await sdk.waitForCondition(next => !active(next) || landed(next) || next.tick > tick || !!(accepted && options.handleDialogue && ui(next)) ||
                (!inTransit && !at(next, from)), left, { expectedTimeout: true });
        } catch (error) {
            throwIfExecutionAborted();
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            break;
        }
    }
    const final = sdk.getState();
    return active(final) && landed(final) ? done : fail('Could not confirm crossing ' + label + '.');
}

// Direct SDK calls have no route leg. Recover the crossing and its exact
// landing from the same transport definitions, including individual chain steps.
type LocAction = Extract<BotAction, { type: 'interactLoc' | 'useItemOnLoc' }>;
let edges: Portal[] | undefined;
function directEdges() {
    if (edges) return edges;
    // Use the same default import as the map and supply planner. In Bun a
    // later require() can return the module namespace instead of the array.
    const rows = transports as Portal[];
    return edges = rows.flatMap((p): Portal[] => {
        if (p.req?.coins || p.req?.coinFare) return [p];
        const a = p.action;
        if (a?.kind === 'chain' && !a.choose?.length) return a.steps.map((step, i) => ({
            ...p, ...step, stand: step.from, action: undefined,
            dest: { level: p.level, ...(a.steps[i + 1]?.from ?? p.dest) },
        }));
        return [p];
    });
}

export function dispatchObstacle(sdk: BotSDK, action: LocAction, initial: BotWorldState | null, send: () => Promise<ActionResult>) {
    const player = initial?.player;
    if (!initial || !player || crossing.getStore() === sdk) return send();
    const from = { x: player.worldX, z: player.worldZ, level: player.level };
    const matches = (l: { x: number; z: number; level: number }) =>
        l.x === action.x && l.z === action.z && l.level === from.level;
    const target = (s: BotWorldState) => s.nearbyLocs.find(l => matches(l) && l.id === action.locId);
    const item = (s: BotWorldState) => action.type === 'useItemOnLoc' ? s.inventory.find(i => i.slot === action.itemSlot)?.id : undefined;
    const candidates = directEdges().filter(p => matches(p) && p.locId === action.locId);
    if (candidates.some(p => p.req?.coins || p.req?.coinFare || (p.action && p.action.kind !== 'walkafter' && p.action.kind !== 'useitem'))) return send();
    const edge = candidates.find(p => p.stand &&
        p.stand.x === from.x && p.stand.z === from.z && (action.type === 'interactLoc'
            ? p.action?.kind !== 'useitem' && action.optionIndex === (p.op ?? 1)
            : p.action?.kind === 'useitem' ? p.action.obj === item(initial)
            : p.action?.kind === 'walkafter' && p.action.knife !== undefined && p.action.knife === item(initial)));
    const original = target(initial);
    const op = action.type === 'interactLoc' && original?.optionsWithIndex.find(o => o.opIndex === action.optionIndex);
    // A direct traversal outside the catalog can only establish movement.
    // Never repeat gathering, banking, paying, switches or arbitrary item uses.
    if (!edge && (!op || !/^(?:cross|traverse|jump|squeeze|climb|crawl|swing|balance|pass|step|hop|vault)(?:[- ](?:across|over|through|under|on|off|up|down))?$/i.test(op.text) ||
        Math.max(Math.abs(from.x - action.x), Math.abs(from.z - action.z)) > 1)) return send();
    const cut = edge?.action?.kind === 'walkafter' ? edge.action : undefined;
    const firstItem = item(initial);
    const { transportUsable }: typeof import('./navgrid/requirements') = require('./navgrid/requirements');
    const { travelCapabilities }: typeof import('./navgrid/travel-capabilities') = require('./navgrid/travel-capabilities');
    return crossObstacle(sdk, {
        useItem: edge?.action?.kind === 'useitem' ? edge.action.obj : undefined,
        from, handleDialogue: true, obstacle: edge ?? { ...action, level: from.level, label: original?.name },
        landed: s => cut ? !target(s) && !!original : edge ? at(s, edge.dest) : !at(s, from),
        usable: s => {
            if (item(s) !== firstItem) return false;
            if (!edge) return true;
            const caps = travelCapabilities(s).transports;
            const proof = verifiedQuestCrossing.getStore();
            if (proof?.sdk === sdk && edge.id === proof.edgeId && s.player?.lifeId === proof.life &&
                caps.questsStarted?.includes(proof.quest) && edge.req?.quests?.includes(proof.quest)) {
                return transportUsable(edge, { ...caps, quests: [...(caps.quests ?? []), proof.quest] });
            }
            return transportUsable(edge, caps);
        },
        send: async ready => {
            const state = sdk.getState();
            const loc = state && target(state);
            if (!ready()) return fail('Approach changed.', 'busy');
            if (!loc) return fail('Waiting for the obstacle to return.', 'obstacle_missing');
            if (loc.reachable === false || (action.type === 'interactLoc' && !loc.optionsWithIndex.some(o =>
                o.opIndex === action.optionIndex && (!op || o.text === op.text)))) return fail('Obstacle action changed.', 'cant_reach');
            return send();
        },
    });
}
