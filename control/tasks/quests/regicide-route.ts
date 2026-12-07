import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { executionContext } from '../../../sdk/execution-context';
import { type Coord, type Portal } from '../../../sdk/navgrid/levels';
import { requestToolkitRoute } from '../../../sdk/navgrid/planner-client';
import { travelCapabilities } from '../../../sdk/navgrid/travel-capabilities';
import { questPhase, walk, type QuestContext } from './shared';
import {
    at, cavernWalk, effect, exactWalk, held, loc, position, recoverHealth, requireEffect, shortWalk, waitForEffect,
    type Effect, type Location, type Tile,
} from './underground-pass-route';
import { reachCompletedPassCavern } from './underground-pass';

export const lordCamp: Tile = [2206, 3252];
export const trackerCamp: Tile = [2257, 3149];
export const campGate: Tile = [2188, 3171];
export const catapult: Location = [2185, 3183, 3976];
const voyageLanding: Tile = [2343, 9622];
const forestLanding: Tile = [2312, 3216];
const arandarSouth: Tile = [2385, 3333];
const arandarNorth: Tile = [2385, 3335];
const arandarGate: Location = [2384, 3334, 3945];
const antiPoison = [185, 183, 181, 2448, 179, 177, 175, 2446];

export function phase(ctx: QuestContext, step: string, activity: string, details: object = {}) {
    questPhase(`regicide-${step}`, { ...details, state: auditFrame(ctx.sdk.getState()) }, activity);
}

export function act(ctx: QuestContext, step: string, target: object,
    dispatch: Parameters<typeof effect>[3], done: Effect, opts: Parameters<typeof effect>[5] = {}) {
    return effect(ctx, step, target, dispatch, done, { ...opts, auditPrefix: 'regicide' });
}

export function useLoc(ctx: QuestContext, step: string, target: Location, done: Effect, opts: Parameters<typeof loc>[4] = {}) {
    return loc(ctx, step, target, done, { ...opts, auditPrefix: 'regicide' });
}

export const itemCount = ({ sdk }: QuestContext, id: number) => sdk.getInventory()
    .reduce((total, item) => item.id === id ? total + item.count : total, 0);

export function feedbackAfter(ctx: QuestContext) {
    const baseline = Math.max(-1, ...ctx.sdk.getState()!.gameMessages.map(message => message.observationId ?? message.tick));
    return (pattern: RegExp) => ctx.sdk.getState()!.gameMessages.some(message =>
        (message.observationId ?? message.tick) > baseline && pattern.test(message.text));
}

function inVoyageTunnel(ctx: QuestContext) {
    const { level, worldX: x, worldZ: z } = position(ctx);
    return level === 0 && x >= 2304 && x < 2368 && z >= 9600 && z < 9664;
}

export function inForestPit(ctx: QuestContext) {
    return inVoyageTunnel(ctx) && position(ctx).worldZ >= 9643;
}

export function inIsafdar(ctx: QuestContext) {
    const { level, worldX: x, worldZ: z } = position(ctx);
    return level === 0 && x >= 2176 && x < 2390 && z >= 3072 && z <= arandarSouth[1];
}

export function inUndergroundPass(ctx: QuestContext) {
    const { level, worldX: x, worldZ: z } = position(ctx);
    return inVoyageTunnel(ctx) && !inForestPit(ctx) || (level === 1 && x >= 1984 && x < 2176 && z >= 4540 && z < 4740) ||
        (level === 0 && x >= 2304 && x < 2500 && z >= 9555 && z < 9920 && !inForestPit(ctx));
}

export async function enterIsafdar(ctx: QuestContext) {
    if (inIsafdar(ctx) || inForestPit(ctx)) return;
    if (!inVoyageTunnel(ctx)) {
        const repairedRoom = () => position(ctx).level === 1 && position(ctx).worldX < 2020;
        if (!repairedRoom()) {
            await reachCompletedPassCavern(ctx);
            await cavernWalk(ctx, [2145, 4647]);
            requireEffect(await useLoc(ctx, 'open-voyage-doors', [2143, 4647, 3334], repairedRoom),
                'The temple doors did not lead to the repaired Well of Voyage.');
        }
        await exactWalk(ctx, [2010, 4711]);
        requireEffect(await useLoc(ctx, 'descend-voyage-well', [2008, 4711, 4004], () => at(ctx, voyageLanding, 0)),
            'The repaired well did not lead to the voyage tunnel.');
    }
    await exactWalk(ctx, [2314, 9624]);
    requireEffect(await useLoc(ctx, 'exit-voyage-tunnel', [2312, 9623, 4007], () => at(ctx, forestLanding, 0)),
        'The voyage tunnel did not lead to Isafdar.');
}

async function leavePit(ctx: QuestContext) {
    const { worldX: x, worldZ: z } = position(ctx);
    const handholds = (await ctx.sdk.scanNearbyLocs(3)).find(entry => entry.id === 3927 && entry.x === x && entry.z === z);
    requireEffect(handholds, `No Regicide pit handholds at ${x}, ${z}.`);
    requireEffect(await useLoc(ctx, 'climb-out-of-pit', [x, z, handholds.id], () => !inForestPit(ctx)),
        'The Regicide pit handholds did not return the player to the forest.');
}

async function curePoison(ctx: QuestContext) {
    const potion = antiPoison.map(id => held(ctx, id)).find(Boolean);
    requireEffect(potion, 'Regicide needs an antipoison dose after the tripwire.');
    requireEffect(await act(ctx, 'drink-antipoison', { id: potion.id }, () => ctx.sdk.sendUseItem(potion.slot, 1),
        () => !ctx.sdk.getInventory().some(item => item.slot === potion.slot && item.id === potion.id)),
    'The antipoison dose was not consumed.');
}

function tile(ctx: QuestContext): Coord {
    const { level, worldX: x, worldZ: z } = position(ctx);
    return { level, x, z };
}

async function crossForestPortal(ctx: QuestContext, portal: Portal) {
    requireEffect(portal.locId !== undefined, `Quest transport ${portal.id} has no location ID.`);
    const location: Location = [portal.x, portal.z, portal.locId];
    const landed = () => at(ctx, [portal.dest.x, portal.dest.z], portal.dest.level);
    const random = portal.locId === 3922 || portal.locId === 3925;
    const from = tile(ctx);
    for (let missed = 0; !landed(); ) {
        const prior = tile(ctx);
        if (portal.locId === 3921 || random) await recoverHealth(ctx, 20, { waitForRegeneration: true });
        const message = feedbackAfter(ctx);
        const crossed = await useLoc(ctx, 'cross-forest-obstacle', location, landed, {
            op: portal.op, timeout: 7_000, settled: () => inForestPit(ctx) || message(/You set off the trap|you slip and fall/i),
        });
        await ctx.sdk.waitForTicks(3);
        if (portal.locId === 3921 && message(/You have been poisoned!/i)) await curePoison(ctx);
        if (crossed || landed()) return true;
        if (inForestPit(ctx)) {
            await leavePit(ctx);
            return false;
        }
        const after = tile(ctx);
        if (!at(ctx, [from.x, from.z], from.level)) return false;
        if (random && message(/You set off the trap|you slip and fall/i)) continue;
        requireEffect(++missed < 3, `Could not cross ${portal.id} from ${prior.x}, ${prior.z}. Last tile ${after.x}, ${after.z}.`);
    }
    return true;
}

/** Use the quest's unlocks with the SDK's mapped hazard cuts and exact obstacle approaches. */
export async function forestWalk(ctx: QuestContext, target: Tile, tracks: boolean) {
    const life = position(ctx).lifeId;
    const destination = { level: 0, x: target[0], z: target[1] };
    const reached = () => at(ctx, target, 0);
    const deniedPortals = ['arandar-gate-in', 'arandar-gate-out'];
    for (let stalls = 0; !reached(); ) {
        requireEffect(position(ctx).lifeId === life, 'The player died while crossing Isafdar.');
        if (inForestPit(ctx)) await leavePit(ctx);
        const start = tile(ctx);
        const caps = travelCapabilities(ctx.sdk.getState()!).transports;
        // The dense woodland opens after the tracker explains the footprints.
        if (tracks) caps.quests = [...(caps.quests ?? []), 'regicide'];
        const { plan, error } = await requestToolkitRoute(start, destination, {
            graph: 'v3', maxPortals: 12, maxWalk: 450, maxMs: 10_000, transports: caps, deniedPortals, travel: false,
        }, executionContext.getStore()?.signal);
        requireEffect(plan, `No Isafdar route from ${start.x}, ${start.z} to ${target.join(', ')}. ${error ?? ''}`);
        let interrupted = false;
        for (const { waypoints, portal } of plan) {
            for (const { x, z } of waypoints.slice(1)) await exactWalk(ctx, [x, z]);
            if (portal && !await crossForestPortal(ctx, portal)) {
                interrupted = true;
                break;
            }
        }
        if (!interrupted) await shortWalk(ctx, target);
        stalls = at(ctx, [start.x, start.z], start.level) ? stalls + 1 : 0;
        requireEffect(stalls < 3, `Isafdar movement stalled at ${start.x}, ${start.z}.`);
    }
}

export async function leaveIsafdar(ctx: QuestContext) {
    if (!inIsafdar(ctx) && !inForestPit(ctx)) return;
    await forestWalk(ctx, arandarSouth, true);
    await passArandarGate(ctx, true);
}

export async function enterThroughArandar(ctx: QuestContext) {
    if (inIsafdar(ctx) || inForestPit(ctx)) return;
    await walk(ctx, ...arandarNorth, 0);
    await passArandarGate(ctx, false);
}

async function passArandarGate(ctx: QuestContext, north: boolean) {
    const landing = north ? arandarNorth : arandarSouth;
    const arrived = () => at(ctx, landing, 0);
    for (let attempt = 0; attempt < 3 && !arrived(); attempt++) {
        const gate = (await ctx.sdk.scanNearbyLocs(5)).find(entry => entry.id === arandarGate[2] &&
            entry.x === arandarGate[0] && entry.z === arandarGate[1]);
        if (gate) await useLoc(ctx, north ? 'leave-arandar' : 'enter-arandar', arandarGate, arrived, { timeout: 5_000 });
        else await ctx.sdk.waitForTicks(3);
    }
    requireEffect(arrived(), 'The Arandar gate did not reach the expected side.');
}
