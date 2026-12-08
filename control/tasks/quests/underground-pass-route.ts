import { auditEvent, auditFeedback, auditFrame } from '../../../sdk/audit-trace';
import { componentAt } from '../../../sdk/navgrid/reach';
import { PRAYER_INDICES } from '../../../sdk/types';
import { continueDialog, questPhase, travel, walk, type QuestContext } from './shared';

export type Tile = readonly [x: number, z: number];
export type Location = readonly [x: number, z: number, id: number];
type Crossing = { loc: Location; from: Tile; to: Tile; damage: number };
export type Effect = () => boolean;

export function position({ sdk }: QuestContext) {
    const player = sdk.getState()?.player;
    if (!player || player.isDead) throw new Error('Underground Pass lost the active player.');
    return player;
}

export function at(ctx: QuestContext, [x, z]: Tile, level = position(ctx).level) {
    const p = position(ctx);
    return p.level === level && p.worldX === x && p.worldZ === z;
}

export function held({ sdk }: QuestContext, id: number) {
    return sdk.getInventory().find(item => item.id === id);
}

export function worn({ sdk }: QuestContext, id: number) {
    return sdk.getEquipment().some(item => item.id === id);
}

export const food = /^(?:lobster|swordfish|shark|salmon|trout|cooked meat|cooked chicken|cake|2\/3 cake|slice of cake|chocolate slice|chocolate cake|tuna|bread|meat pie|half a meat pie|meat pizza|1\/2 meat pizza|stew)$/i;
export const emptyFoodContainers: ReadonlySet<number> = new Set([229, 1923, 2313]); // Vial, bowl, and pie dish.

export async function recoverHealth(ctx: QuestContext, minimum: number, { waitForRegeneration = false } = {}) {
    let misses = 0;
    while (position(ctx).hp < minimum && misses < 3) {
        const meal = ctx.sdk.findInventoryItem(food);
        if (!meal) break;
        const before = position(ctx).hp;
        await ctx.bot.eatFood(meal);
        misses = position(ctx).hp > before ? 0 : misses + 1;
    }
    if (position(ctx).hp >= minimum) return;
    if (waitForRegeneration) {
        await restForHealth(ctx, minimum);
        return;
    }
    throw new Error(`Underground Pass needs ${minimum} Hitpoints here. Restore health and resume.`);
}

async function restForHealth(ctx: QuestContext, minimum: number) {
    const { sdk, bot } = ctx;
    const { worldX: x, worldZ: z, level, lifeId } = position(ctx);
    const checkRestingTile = () => {
        const p = position(ctx);
        const onTrap = sdk.getState()?.nearbyLocs.some(loc => loc.level === level && loc.x === x &&
            ((loc.id === 3234 && (loc.z === z || loc.z === z - 1)) || (loc.id === 3230 && loc.z === z)));
        // Trap damage leaves the combat flag active for a while without an opponent.
        const hasOpponent = p.combat.inCombat && p.combat.targetType !== 'none';
        requireEffect(p.lifeId === lifeId && at(ctx, [x, z], level) && !hasOpponent && !onTrap,
            'Underground Pass needs a safe place to wait for Hitpoints.');
        return p;
    };
    checkRestingTile();
    const prayer = sdk.getPrayerState();
    const rapidHeal = PRAYER_INDICES.rapid_heal;
    const prayerReserve = 25;
    const enabled = !!(prayer && prayer.prayerPoints > prayerReserve && prayer.prayerLevel >= 22 &&
        !prayer.activePrayers[rapidHeal] && (await bot.activatePrayer('rapid_heal')).success);
    try {
        let polls = 0;
        while (checkRestingTile().hp < minimum) {
            const before = position(ctx).hp;
            const currentPrayer = sdk.getPrayerState();
            if (enabled && currentPrayer?.activePrayers[rapidHeal] && currentPrayer.prayerPoints <= prayerReserve) {
                await bot.deactivatePrayer('rapid_heal');
            }
            if (polls++ % 20 === 0) {
                questPhase('upass-wait-for-health', { hp: before, minimum, x, z, level },
                    `Recovering Hitpoints for the Underground Pass (${before}/${minimum})`);
            }
            await sdk.waitForTicks(5);
            requireEffect(checkRestingTile().hp >= before, 'Underground Pass took damage while waiting for Hitpoints.');
        }
    } finally {
        if (enabled && sdk.getPrayerState()?.activePrayers[rapidHeal]) await bot.deactivatePrayer('rapid_heal');
    }
}

export async function makeRoom(ctx: QuestContext, slots: number) {
    const backpack = () => ctx.sdk.getInventory();
    for (let misses = 0; 28 - backpack().length < slots && misses < 3;) {
        const empty = backpack().find(item => emptyFoodContainers.has(item.id));
        if (empty) {
            const needed = slots - (28 - backpack().length);
            const available = backpack().filter(item => item.id === empty.id).length;
            const result = await ctx.bot.dropItem(empty, Math.min(needed, available));
            auditEvent('check', 'upass-room-for-quest-items', { slots, id: empty.id,
                gained: result.slotsDropped, message: result.message });
            requireEffect(result.success, result.message);
            misses = 0;
            continue;
        }
        const meal = backpack().find(item => food.test(item.name));
        if (!meal) break;
        const before = backpack().length;
        const result = await ctx.bot.eatFood(meal);
        const remaining = backpack().find(item => item.slot === meal.slot);
        misses = !remaining || remaining.id !== meal.id || remaining.count < meal.count ? 0 : misses + 1;
        auditEvent('check', 'upass-room-for-quest-items', { slots, id: meal.id,
            gained: before - backpack().length, message: result.message });
        if (28 - backpack().length < slots) await ctx.sdk.waitForTicks(3);
    }
    requireEffect(28 - backpack().length >= slots, `Need ${slots} free backpack slots for the next Underground Pass handoff.`);
}

export async function waitForEffect(ctx: QuestContext, done: Effect, timeout = 6_000) {
    if (!done()) await ctx.sdk.waitForCondition(done, timeout).catch(() => null);
    return done();
}

export async function effect(ctx: QuestContext, step: string, target: object,
    send: () => Promise<{ success: boolean; message: string }>, done: Effect, options: {
        dialogs?: RegExp[]; timeout?: number; settled?: Effect; auditPrefix?: string;
    } = {}) {
    const before = ctx.sdk.getState();
    const life = position(ctx).lifeId;
    if (done()) return true;
    const start = performance.now();
    const result = await send();
    const deadline = Date.now() + (options.timeout ?? 8_000);
    const observationReady = () => {
        if (position(ctx).lifeId !== life) throw new Error(`Player died during ${step}.`);
        return done() || options.settled?.() || Boolean(options.dialogs && ctx.sdk.getDialog()?.isOpen);
    };
    while (Date.now() < deadline) {
        try {
            await ctx.sdk.waitForCondition(observationReady, deadline - Date.now(), { expectedTimeout: true });
        } catch (error) {
            if (!(error instanceof Error) || error.message !== 'waitForCondition timed out') throw error;
            break;
        }
        if (options.dialogs && ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, options.dialogs, 40);
        if (done() || options.settled?.()) break;
    }
    const observed = done();
    const after = ctx.sdk.getState();
    auditEvent(observed ? 'check' : 'setback', `${options.auditPrefix ?? 'upass'}-${step}`, {
        ...target, result, observed, elapsedMs: Math.round(performance.now() - start),
        before: auditFrame(before), after: auditFrame(after), feedback: auditFeedback(after, before?.tick ?? 0),
    });
    return observed;
}

export async function loc(ctx: QuestContext, step: string, location: Location, done: Effect, options: {
    op?: number; item?: number; dialogs?: RegExp[]; timeout?: number; settled?: Effect; auditPrefix?: string;
} = {}) {
    const [x, z, id] = location;
    const op = options.op ?? 1;
    return effect(ctx, step, { x, z, id, op, item: options.item }, async () => {
        if (options.item === undefined) return ctx.sdk.sendInteractLoc(x, z, id, op);
        const source = held(ctx, options.item);
        if (!source) throw new Error(`Item ${options.item} is missing at ${step}.`);
        return ctx.sdk.sendUseItemOnLoc(source.slot, x, z, id);
    }, done, options);
}

export function requireEffect(observed: unknown, message: string): asserts observed {
    if (!observed) throw new Error(message);
}

export function requireArdougneBankAccess(ctx: QuestContext) {
    const p = position(ctx);
    // The booth row and the adjoining walls enclose the staff side of this bank.
    requireEffect(p.level !== 0 || p.worldZ !== 3330 || p.worldX < 2613 || p.worldX > 2621,
        'The account is behind the Ardougne bank booths. The saved tile has no accessible exit.');
}

export async function cityGate(ctx: QuestContext, west: boolean) {
    const crossed = () => west ? position(ctx).worldX <= 2556 : position(ctx).worldX >= 2559;
    if (crossed()) return;
    if (west) requireArdougneBankAccess(ctx);
    await travel(ctx, west ? 2559 : 2556, 3300, 0);
    const gate: Location = west ? [2558, 3300, 2049] : [2557, 3300, 2048];
    requireEffect(await loc(ctx, 'ardougne-gate', gate, crossed), 'The West Ardougne gate did not cross.');
}

export async function travelOutOfWestArdougne(ctx: QuestContext, x: number, z: number, tolerance: number) {
    const p = position(ctx);
    if (p.level === 0 && p.worldX >= 2432 && p.worldX <= 2556 && p.worldZ >= 3264 && p.worldZ <= 3327) {
        await cityGate(ctx, false);
    }
    const landing = position(ctx);
    if (landing.level === 0 && landing.worldX >= 2559 && landing.worldX <= 2560 &&
        landing.worldZ >= 3299 && landing.worldZ <= 3300) {
        await ctx.sdk.waitForTicks(2);
        await shortWalk(ctx, [2563, 3304]);
    }
    await travel(ctx, x, z, tolerance);
}

export async function exactWalk(ctx: QuestContext, tile: Tile) {
    if (at(ctx, tile)) return;
    let message = '';
    for (let attempt = 0; attempt < 3 && !at(ctx, tile); attempt++) {
        const p = position(ctx);
        if (attempt && Math.max(Math.abs(p.worldX - tile[0]), Math.abs(p.worldZ - tile[1])) <= 12) {
            await ctx.sdk.sendWalk(...tile, false);
            if (await waitForEffect(ctx, () => at(ctx, tile), 5_000)) return;
        }
        const result = await ctx.bot.walkTo(...tile, 0);
        message = result.message;
        if (!at(ctx, tile)) await ctx.sdk.waitForTicks(5);
    }
    requireEffect(at(ctx, tile), `Could not reach ${tile.join(', ')}. ${message}`);
}

export async function shortWalk(ctx: QuestContext, tile: Tile) {
    if (at(ctx, tile)) return;
    for (let attempt = 0; attempt < 3; attempt++) {
        await ctx.sdk.sendWalk(...tile, false);
        if (await waitForEffect(ctx, () => at(ctx, tile), 4_000)) return;
    }
    requireEffect(at(ctx, tile), `Could not step to ${tile.join(', ')} after the scripted crossing.`);
}

export function onComponent(ctx: QuestContext, plane: number, [x, z]: Tile) {
    const p = position(ctx);
    const target = componentAt(plane, x, z);
    return p.level === plane && target !== 0 && componentAt(plane, p.worldX, p.worldZ) === target;
}

export const othainianBridgeEdge: Tile = [2125, 4566];
const othainianRefuge: Tile = [2123, 4581];

export async function restAwayFromOthainian(ctx: QuestContext) {
    const { sdk } = ctx;
    if (!at(ctx, othainianRefuge, 1)) {
        const result = await sdk.sendWalk(...othainianRefuge, true);
        requireEffect(result.success && await waitForEffect(ctx, () => at(ctx, othainianRefuge, 1), 8_000),
            'Could not retreat from Othainian to a safe place to heal.');
    }
    const hp = position(ctx).hp;
    while (position(ctx).combat.inCombat && position(ctx).combat.targetType !== 'none') {
        await sdk.waitForTicks(2);
        requireEffect(at(ctx, othainianRefuge, 1) && position(ctx).hp >= hp,
            'Othainian followed the player into the healing area.');
    }
    await recoverHealth(ctx, Math.min(position(ctx).maxHp, 45), { waitForRegeneration: true });
}

export async function cross(ctx: QuestContext, step: string, crossing: Crossing, { restBeforeCrossing = false } = {}) {
    const plane = position(ctx).level;
    if (onComponent(ctx, plane, crossing.to)) return true;
    const minimumHp = Math.min(position(ctx).maxHp, crossing.damage + 2);
    if (restBeforeCrossing && crossing.from[0] === othainianBridgeEdge[0] && crossing.from[1] === othainianBridgeEdge[1] &&
        position(ctx).hp < minimumHp && !ctx.sdk.findInventoryItem(food)) {
        await restAwayFromOthainian(ctx);
    }
    await exactWalk(ctx, crossing.from);
    await recoverHealth(ctx, minimumHp, { waitForRegeneration: restBeforeCrossing });
    const epoch = ctx.sdk.getState()!.tick;
    const crossed = await loc(ctx, step, crossing.loc, () => at(ctx, crossing.to, plane), {
        dialogs: [],
        settled: () => position(ctx).level !== plane || ctx.sdk.getState()!.gameMessages.some(message =>
            message.tick > epoch && message.type === 0 && /slip back down/i.test(message.text)),
    });
    await ctx.sdk.waitForTicks(3);
    if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx, [], 40);
    return crossed;
}

function gridPath(start: Tile, blocked: ReadonlySet<string>): Tile[] {
    const visited = new Set([start.join(',')]);
    const queue: { tile: Tile; path: Tile[] }[] = [{ tile: start, path: [] }];
    for (const { tile: [x, z], path } of queue) {
        if (x <= 2466) return path;
        const candidates: Tile[] = [[x - 1, z], [x, z - 1], [x, z + 1], [x + 1, z]];
        for (const tile of candidates) {
            const [nx, nz] = tile;
            const key = tile.join(',');
            if (nx > 2477 || nz < 9673 || nz > 9682 || visited.has(key) || blocked.has(key)) continue;
            visited.add(key);
            queue.push({ tile, path: [...path, tile] });
        }
    }
    throw new Error('No trap-grid route remains after observed falls.');
}

export function inGridPit(ctx: QuestContext) {
    const p = position(ctx);
    return p.level === 0 && p.worldX >= 2390 && p.worldX <= 2401 && p.worldZ >= 9555 && p.worldZ <= 9565;
}

export async function crossGrid(ctx: QuestContext) {
    const blocked = new Set<string>();
    // Leave health after the fall for attacks while the player climbs out.
    const minimumHp = Math.min(position(ctx).maxHp, 31);
    while (true) {
        if (inGridPit(ctx)) {
            await recoverHealth(ctx, minimumHp);
            await ctx.sdk.waitForTicks(3);
            // The fall can move the player into the pit before the damage is applied.
            await recoverHealth(ctx, minimumHp);
            const { worldX, worldZ } = position(ctx);
            const climbed = await loc(ctx, 'climb-trap-pit', [worldX, worldZ, 3365], () => at(ctx, [2477, 9677]));
            requireEffect(climbed, 'Could not climb out of the trap-grid pit.');
        }
        const { worldX: x, worldZ: z } = position(ctx);
        const start: Tile = z >= 9673 && z <= 9682 && x >= 2466 && x <= 2477 ? [x, z] : [2477, 9677];
        await exactWalk(ctx, start);
        const path = gridPath(start, blocked);
        let fell = false;
        for (const tile of path) {
            await recoverHealth(ctx, minimumHp);
            const reached = await effect(ctx, 'grid-step', { tile }, async () => {
                const sent = await ctx.sdk.sendWalk(...tile, false);
                await ctx.sdk.waitForTicks(5);
                return sent;
            }, () => at(ctx, tile) && !inGridPit(ctx), { settled: () => inGridPit(ctx), timeout: 3_000 });
            if (inGridPit(ctx)) {
                const [x, z] = tile;
                const band = (col: number) => [col <= 2470, col >= 2469 && col <= 2474, col >= 2473].join(',');
                const row = 9673 + 2 * Math.floor((z - 9673) / 2);
                for (let col = 2467; col <= 2476; col++) {
                    if (band(col) === band(x)) {
                        blocked.add(`${col},${row}`);
                        blocked.add(`${col},${row + 1}`);
                    }
                }
                fell = true;
                break;
            }
            requireEffect(reached, `Could not step onto trap-grid tile ${tile.join(', ')}.`);
        }
        if (!fell) return;
    }
}

const cavernBridges: readonly [loc: Location, westOrSouth: Tile, eastOrNorth: Tile][] = [
    [[2156, 4582, 3255], [2155, 4582], [2159, 4582]],
    [[2147, 4583, 3255], [2146, 4583], [2150, 4583]],
    [[2142, 4562, 3254], [2142, 4561], [2142, 4565]],
    [[2126, 4566, 3255], othainianBridgeEdge, [2129, 4566]],
    [[2143, 4604, 3255], [2142, 4604], [2146, 4604]],
    [[2160, 4625, 3255], [2160, 4624], [2160, 4628]],
    [[2161, 4637, 3254], [2161, 4636], [2161, 4640]],
    [[2161, 4654, 3255], [2161, 4653], [2161, 4657]],
    [[2162, 4663, 3254], [2162, 4662], [2162, 4666]],
    [[2121, 4686, 3255], [2120, 4686], [2124, 4686]],
    [[2145, 4717, 3254], [2145, 4716], [2145, 4720]],
    [[2158, 4724, 3254], [2157, 4724], [2161, 4724]],
    [[2164, 4686, 3255], [2163, 4686], [2167, 4686]],
    [[2154, 4690, 3254], [2154, 4689], [2154, 4693]],
];

export async function cavernWalk(ctx: QuestContext, target: Tile) {
    const goal = componentAt(1, ...target);
    requireEffect(goal, `No cavern floor at ${target.join(', ')}.`);
    const crossings = cavernBridges.flatMap(([loc, a, b]) => [{ loc, from: a, to: b, damage: 28 },
        { loc, from: b, to: a, damage: 28 }]);
    let falls = 0;
    while (!onComponent(ctx, 1, target)) {
        const p = position(ctx);
        if (p.level === 0) {
            const south = p.worldZ < 9856;
            const tunnel: Location = south ? [2336, 9793, 3223] : [2304, 9915, 3223];
            await walk(ctx, south ? 2336 : 2305, south ? 9794 : 9915, 0);
            requireEffect(await loc(ctx, 'climb-cavern-tunnel', tunnel, () => position(ctx).level === 1),
                'The cavern tunnel did not return to the upper platforms.');
            continue;
        }
        const from = componentAt(1, p.worldX, p.worldZ);
        const seen = new Set([from]);
        const queue: { component: number; path: Crossing[] }[] = [{ component: from, path: [] }];
        let route: Crossing[] | undefined;
        for (const { component, path } of queue) {
            if (component === goal) {
                route = path;
                break;
            }
            for (const edge of crossings) {
                if (componentAt(1, ...edge.from) !== component) continue;
                const next = componentAt(1, ...edge.to);
                if (!next || seen.has(next)) continue;
                seen.add(next);
                queue.push({ component: next, path: [...path, edge] });
            }
        }
        requireEffect(route?.length, `No cavern crossing route from ${p.worldX}, ${p.worldZ} to ${target.join(', ')}.`);
        for (const crossing of route) {
            if (await cross(ctx, 'cavern-bridge', crossing, { restBeforeCrossing: true })) continue;
            requireEffect(position(ctx).level === 0, 'Cavern bridge did not land or register a fall.');
            requireEffect(++falls < 20, 'Repeated cavern bridge falls exhausted the recovery attempts.');
            break;
        }
    }
    await exactWalk(ctx, target);
}
