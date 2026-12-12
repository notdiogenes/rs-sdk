import { auditEvent, auditState } from '../../../sdk/audit-trace.ts';
import { throwIfExecutionAborted } from '../../../sdk/execution-context.ts';
import { wildernessLevel } from '../../../sdk/navgrid/teleports.ts';
import type { BotWorldState } from '../../../sdk/types';
import { bankLocations } from '../../bank-locations.ts';
import type { QuestContext } from './shared';

export function inMerlinWilderness(state: BotWorldState) {
    const p = state.player;
    return !!p && wildernessLevel({ x: p.worldX, z: p.worldZ, level: p.level }) > 0;
}

function carried(state: BotWorldState, id: number) {
    return state.inventory.reduce((sum, item) => item.id === id ? sum + item.count : sum, 0);
}

export async function bankMerlinWildernessLoadout(ctx: QuestContext): Promise<void> {
    const { sdk, bot } = ctx;
    const entry = sdk.getState();
    if (!entry?.player || entry.player.isDead || inMerlinWilderness(entry)) throw new Error('No living player at the bank.');
    const life = entry.player.lifeId;
    const current = () => {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.player || state.player.isDead || state.player.lifeId !== life) {
            throw new Error('Player life changed while banking for the Chaos altar.');
        }
        return state;
    };

    async function depositBackpack() {
        let stalled = 0;
        try {
            while (current().inventory.length) {
                if (!sdk.isBankOpen()) {
                    const opened = await bot.openBank();
                    if (!sdk.isBankOpen()) throw new Error(`Could not open the bank before the Chaos altar trip. ${opened.message}`);
                }
                const before = current();
                const item = before.inventory[0];
                if (!item) break;
                const count = carried(before, item.id);
                const result = await bot.depositItem(item, -1);
                if (carried(current(), item.id) < count) {
                    stalled = 0;
                    continue;
                }
                auditEvent('setback', 'merlins-crystal-altar-deposit-stalled', { itemId: item.id, message: result.message });
                if (++stalled >= 3) throw new Error(`Could not bank ${item.name} before the Chaos altar trip.`);
            }
        } finally {
            if (sdk.isBankOpen()) await bot.closeBank();
        }
        if (sdk.isBankOpen()) throw new Error('Bank stayed open before the Chaos altar trip.');
    }

    // A full backpack must be emptied before removing even the first equipped item.
    await depositBackpack();
    for (const worn of [...current().equipment]) {
        const result = await bot.unequipItem(worn);
        await sdk.waitForTicks(1);
        const after = current();
        if (after.equipment.some(item => item.slot === worn.slot) || !carried(after, worn.id)) {
            throw new Error(`Could not remove ${worn.name} before the Chaos altar trip. ${result.message}`);
        }
    }
    await depositBackpack();
    await sdk.waitForTicks(1);
    const empty = current();
    if (empty.inventory.length || empty.equipment.length || sdk.isBankOpen()) {
        throw new Error('Refusing to enter the Wilderness with an unverified bank deposit.');
    }
    auditEvent('check', 'merlins-crystal-altar-banked', { before: auditState(entry), state: auditState(empty) });
}

// The temple's only gap is north of the altar. Round the lava, then follow
// one southbound column until well past the Wilderness boundary at z=3520.
export const merlinSouthExit = [[3212, 3584], [3212, 3550], [3212, 3515]] as const;
const bank = bankLocations.west;

function living(ctx: QuestContext, life?: number) {
    throwIfExecutionAborted();
    const state = ctx.sdk.getState();
    const p = state?.player;
    if (!state || !p || p.isDead || p.level !== 0 || (life !== undefined && life !== p.lifeId)) {
        throw new Error('Player life or floor changed on the Chaos altar route.');
    }
    return state;
}

function checkEmpty(state: BotWorldState) {
    if (state.inventory.length || state.equipment.length) {
        throw new Error('Refusing to enter the Wilderness with carried or equipped items.');
    }
}

async function walkLeg(ctx: QuestContext, x: number, z: number, life: number) {
    const result = await ctx.bot.walkTo(x, z, 2);
    await ctx.sdk.waitForTicks(1);
    const state = living(ctx, life);
    const p = state.player!;
    const arrived = Math.max(Math.abs(x - p.worldX), Math.abs(z - p.worldZ)) <= 2;
    auditEvent(arrived ? 'check' : 'setback', 'merlins-crystal-altar-waypoint', {
        x, z, arrived, message: result.message, state: auditState(state),
    });
    if (!arrived) throw new Error(`Could not confirm Chaos altar waypoint (${x}, ${z}): ${result.message}`);
    return state;
}

export async function leaveMerlinWilderness(ctx: QuestContext) {
    let state = living(ctx);
    if (!inMerlinWilderness(state)) return false;
    const life = state.player!.lifeId;
    for (const [x, z] of merlinSouthExit) {
        // Resume a partially completed escape without walking back north.
        if (!inMerlinWilderness(state)) break;
        if (state.player!.worldZ <= z + 2) continue;
        state = await walkLeg(ctx, x, z, life);
    }
    if (inMerlinWilderness(state) || state.player!.worldZ >= 3520) throw new Error('Could not verify a southern Wilderness exit.');
    auditEvent('check', 'merlins-crystal-altar-exited', { state: auditState(state) });
    await walkLeg(ctx, bank.x, bank.z, life);
    return true;
}

export async function prepareMerlinWilderness(ctx: QuestContext) {
    const start = living(ctx);
    const life = start.player!.lifeId;
    // A restart inside the Wilderness can only continue the approach empty.
    if (inMerlinWilderness(start)) {
        if (!start.inventory.length && !start.equipment.length) return;
        await leaveMerlinWilderness(ctx);
    } else {
        const result = await ctx.bot.travelTo({ x: bank.x, z: bank.z, level: 0 }, { tolerance: 2 });
        const p = living(ctx, life).player!;
        if (Math.max(Math.abs(p.worldX - bank.x), Math.abs(p.worldZ - bank.z)) > 2) {
            throw new Error(`Could not reach the bank for the Chaos altar trip: ${result.message}`);
        }
    }
    await bankMerlinWildernessLoadout(ctx);
    for (const [x, z] of merlinSouthExit.slice().reverse()) {
        checkEmpty(living(ctx, life));
        await walkLeg(ctx, x, z, life);
    }
    checkEmpty(living(ctx, life));
}
