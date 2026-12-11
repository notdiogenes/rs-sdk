import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { PlayerState } from '../../sdk/types';
import { BreadReturnError } from './bread-loot';
import { changeFloor, continueDialog, travel, walk, type QuestContext } from './quests/shared';

const bread = 2309, coins = 995;
const bakeryStalls = [
    { at: [2667, 3310], stand: [2668, 3312] },
    { at: [2655, 3311], stand: [2654, 3312] },
    { at: [2667, 3310], stand: [2666, 3310] },
    { at: [2655, 3311], stand: [2656, 3313] },
    { at: [2667, 3310], stand: [2666, 3311] },
    { at: [2655, 3311], stand: [2657, 3312] },
    { at: [2667, 3310], stand: [2667, 3312] },
] as const;
const inWatchRoom = (p: PlayerState) => p.level === 1 && p.worldX >= 2543 && p.worldX <= 2550 &&
    p.worldZ >= 3111 && p.worldZ <= 3118;
const count = ({ sdk }: QuestContext, id: number) => countItems(sdk.getInventory(), id);
const level = ({ sdk }: QuestContext, name: string) => sdk.getSkill(name)?.level ?? 0;
const guardReserve = (p: PlayerState) => Math.min(12, Math.max(2, p.maxHp - 2));
type Source = 'bread-stall' | 'bread-watchman';

export function thievingBreadBlocker(ctx: QuestContext, source: Source, target: number): string | undefined {
    const missing = target - count(ctx, bread);
    if (missing <= 0) return;
    const state = ctx.sdk.getState();
    const p = state?.player;
    if (!p || p.isDead) return 'No active player for Thieving.';
    const watchman = source === 'bread-watchman';
    const required = watchman ? 65 : 5;
    if (level(ctx, 'Thieving') < required) return `Requires Thieving ${required}.`;
    // A Watchman stun deals 3. Use Biohazard's guard retreat threshold at the market.
    const reserve = watchman ? 3 : guardReserve(p);
    if (p.hp <= reserve) return `Requires more than ${reserve} Hitpoints.`;
    const slots = missing + Number(watchman && !count(ctx, coins));
    if (28 - ctx.sdk.getInventory().length < slots) return `Requires ${slots} free inventory slots.`;
    const quest = state.questJournal?.[7349];
    if (watchman && !inWatchRoom(p) && level(ctx, 'Agility') < 18 && quest !== 'in-progress' && quest !== 'complete') {
        return 'The Watchtower needs Agility 18 or the Watchtower quest started.';
    }
}

function checkLife({ sdk }: QuestContext) {
    const life = sdk.getState()?.player?.lifeId;
    return () => {
        throwIfExecutionAborted();
        const p = sdk.getState()?.player;
        if (!p || p.isDead || p.lifeId !== life) throw new Error('Lost the active player while stealing bread.');
        return p;
    };
}

/** Collect up to the requested total. Discard only incidental loot from this pull. */
export async function collectBakeryBread(ctx: QuestContext, target: number): Promise<void> {
    const { sdk, bot } = ctx;
    const player = checkLife(ctx);
    let failed = 0;
    let approach = 0;
    let interruptions = 0;
    let pullsWithoutBread = 0;
    // The client can keep inCombat set after the guard has gone. The stall checks
    // the last ten combat ticks, so distinguish recent hits from a stale target.
    const coolingDown = () => {
        const { lastDamageTick, inCombat } = player().combat;
        return lastDamageTick >= 0 ? (sdk.getState()?.tick ?? 0) - lastDamageTick < 10 : inCombat;
    };
    async function retreat() {
        await travel(ctx, 2677, 3320, 2);
        await sdk.waitForTicks(10);
        const p = player();
        auditEvent('setback', 'bread-stall-retreat', { interruptions, failed, approach,
            lastDamageTick: p.combat.lastDamageTick, state: auditFrame(sdk.getState()) });
        if (p.hp <= guardReserve(p)) throw new Error('Too few Hitpoints to approach the bakery stalls again.');
        if (++interruptions >= 12) throw new Error('Could not get clear of the market guards.');
    }
    while (count(ctx, bread) < target) {
        const blocked = thievingBreadBlocker(ctx, 'bread-stall', target);
        if (blocked) throw new Error(blocked);
        const spot = bakeryStalls[approach % bakeryStalls.length]!;
        await travel(ctx, spot.stand[0], spot.stand[1], 0);
        await bot.dismissBlockingUI();
        if (coolingDown()) {
            await retreat();
            continue;
        }
        const findStall = async () => (await sdk.scanNearbyLocs(5)).find(loc =>
            loc.id === 2561 && loc.x === spot.at[0] && loc.z === spot.at[1]);
        let stall = await findStall();
        if (!stall) {
            // Empty stalls become market tables until they restock.
            await sdk.waitForTicks(8);
            stall = await findStall();
        }
        const before = count(ctx, bread);
        const occupied = new Set(sdk.getInventory().map(item => item.slot));
        if (coolingDown()) {
            await retreat();
            continue;
        }
        const reason = thievingBreadBlocker(ctx, 'bread-stall', target);
        if (reason) throw new Error(reason);
        const action = stall ? await sdk.sendInteractLoc(stall.x, stall.z, stall.id, 2) : undefined;
        if (action?.success) await sdk.waitForTicks(4);
        const p = player();
        const extra = action?.success ? sdk.getInventory().find(item =>
            (item.id === 1891 || item.id === 1901) && !occupied.has(item.slot)) : undefined;
        const after = count(ctx, bread);
        const interrupted = coolingDown() || p.hp <= guardReserve(p);
        auditEvent('check', 'bread-stall', { spot, target, before, after, incidental: extra?.id, failed,
            interrupted, lastDamageTick: p.combat.lastDamageTick, stallPresent: !!stall, action, state: auditFrame(sdk.getState()) });
        if (interrupted) await retreat();
        if (after > before) {
            failed = interruptions = pullsWithoutBread = 0;
        } else if (extra) {
            // Drop only the newly occupied slot. A dispatch can precede the
            // inventory update, particularly during recovery from a guard.
            const stillHeld = () => sdk.getInventory().some(item => item.slot === extra.slot && item.id === extra.id);
            for (let attempt = 1; attempt <= 2 && stillHeld(); attempt++) {
                player();
                const result = await sdk.sendDropItem(extra.slot);
                for (let tick = 0; tick < 8 && stillHeld(); tick++) {
                    await sdk.waitForTicks(1);
                    player();
                }
                auditEvent(stillHeld() ? 'setback' : 'check', 'bread-stall-clear', {
                    attempt, id: extra.id, slot: extra.slot, cleared: !stillHeld(), result, state: auditFrame(sdk.getState()),
                });
            }
            if (stillHeld() && 28 - sdk.getInventory().length < target - after) {
                throw new Error('No space for bread after attempting to clear incidental stall loot.');
            }
            failed = interruptions = 0;
            if (++pullsWithoutBread >= 25) throw new Error('The bakery stalls yielded no bread after repeated successful pulls.');
        } else {
            approach++;
            if (++failed >= 12) throw new Error('The bakery stalls did not yield loot from the available approaches.');
        }
    }
}

async function leaveWatchRoom(ctx: QuestContext, player: () => PlayerState) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        let reason: string | undefined;
        try {
            await walk(ctx, 2544, 3112, 0);
            if (inWatchRoom(player())) await changeFloor(ctx, 'down', 2544, 3111, 0);
        } catch (error) {
            reason = String(error);
        }
        const p = player();
        const returned = p.level === 0 && Math.max(Math.abs(p.worldX - 2544), Math.abs(p.worldZ - 3112)) <= 1;
        auditEvent(returned ? 'milestone' : 'setback', 'bread-watchman-return', {
            attempt, returned, reason, state: auditFrame(ctx.sdk.getState()),
        });
        if (returned) return;
        if (!inWatchRoom(p)) break;
    }
    throw new BreadReturnError('Could not verify the return from the Watchtower first floor.');
}

async function enterWatchRoom(ctx: QuestContext, player: () => PlayerState) {
    if (inWatchRoom(player())) return;
    const { sdk, bot } = ctx;
    const rocks = level(ctx, 'Agility') >= 18;
    const [x, z, id] = rocks ? [2548, 3119, 2299] as const : [2544, 3111, 2833] as const;
    await travel(ctx, x, z + 1, 0);
    await bot.dismissBlockingUI();
    player();
    const action = await sdk.sendInteractLoc(x, z, id, 1);
    if (!action.success) throw new Error(`Cannot enter the Watchtower: ${action.message}`);
    // The guard checks the Watchtower quest before allowing the inside ladder.
    if (!rocks) await continueDialog(ctx);
    for (let step = 0; step < 8 && !inWatchRoom(player()); step++) await sdk.waitForTicks(1);
    auditEvent('check', 'bread-watchman-entry', { x, z, id, arrived: inWatchRoom(player()), state: auditFrame(sdk.getState()) });
    if (!inWatchRoom(player())) throw new Error('Could not enter the Watchtower first floor.');
}

/** Return to the ground floor even when the Watchmen are unavailable or a stun uses the remaining HP reserve. */
export async function pickpocketBread(ctx: QuestContext, target: number): Promise<void> {
    if (count(ctx, bread) >= target) return;
    const { sdk, bot } = ctx;
    const player = checkLife(ctx);
    let misses = 0;
    let stunned = false;
    try {
        const blocked = thievingBreadBlocker(ctx, 'bread-watchman', target);
        if (blocked) throw new Error(blocked);
        await enterWatchRoom(ctx, player);
        // The floor change can arrive before the first upstairs NPC snapshot.
        if (!sdk.getNearbyNpcs().some(n => n.id === 34)) await sdk.waitForTicks(2);
        while (count(ctx, bread) < target) {
            if (!inWatchRoom(player())) throw new Error('Left the Watchtower before obtaining bread.');
            const reason = thievingBreadBlocker(ctx, 'bread-watchman', target);
            if (reason) throw new Error(reason);
            const combat = player().combat;
            // A stun sets the client combat indicator well past the server's eight-tick cooldown.
            if (combat.inCombat && (!stunned || combat.targetType !== 'none')) {
                throw new Error('Cannot pickpocket Watchmen during combat.');
            }
            if (stunned && combat.lastDamageTick >= 0) {
                const cooldown = combat.lastDamageTick + 8 - sdk.getState()!.tick;
                if (cooldown > 0) {
                    await sdk.waitForTicks(cooldown);
                    continue;
                }
            }
            const npc = sdk.getNearbyNpcs().find(n => n.id === 34 && n.hp !== 0 && !n.inCombat && n.reachable !== false);
            if (!npc) throw new Error('No reachable Watchman on the first floor.');
            const before = count(ctx, bread);
            const result = await bot.pickpocketNpc(npc);
            // The SDK can observe the failure message two ticks before stun damage is applied.
            stunned = result.reason === 'stunned';
            await sdk.waitForTicks(stunned ? 11 : 1);
            player();
            const after = count(ctx, bread);
            auditEvent('check', 'bread-watchman', { npc: npc.index, result, target, before, after,
                state: auditFrame(sdk.getState()) });
            if (after > before) misses = 0;
            else if (++misses >= 8) throw new Error('The Watchmen yielded no bread after eight attempts.');
        }
    } finally {
        if (inWatchRoom(player())) await leaveWatchRoom(ctx, player);
    }
}
