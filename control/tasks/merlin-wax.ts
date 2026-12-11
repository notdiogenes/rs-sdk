import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState } from '../../sdk/types';
import { questFood } from './quests/quest-combat';
import { questPhase, travel, type QuestContext } from './quests/shared';
import { toolkitLoc } from './quests/toolkit-quest';

// Active beehives (loc 68) in m43_53. Preserve the original two approaches to the centre hive.
export const merlinHives = [
    [2759, 3444], [2758, 3447], [2758, 3440], [2755, 3440], [2755, 3443],
    [2755, 3447], [2762, 3440], [2762, 3443], [2762, 3447],
] as const;
type Hive = typeof merlinHives[number];
const hiveApproaches = [[2757, 3444], [2757, 3445]] as const;
const waxBucket = 30;
const emptyBucket = 1925;
const repellent = 28;
const beeSting = /bees fly out of the hive and sting you/i;

function atGroundTile(state: BotWorldState | null | undefined, [x, z]: readonly [number, number], tolerance = 0) {
    const player = state?.player;
    return !!player && !player.isDead && player.level === 0 &&
        Math.max(Math.abs(x - player.worldX), Math.abs(z - player.worldZ)) <= tolerance;
}

export function nearMerlinsBeehives(state: BotWorldState | null | undefined) {
    return atGroundTile(state, merlinHives[0], 10);
}

function merlinsWaxText(state: BotWorldState) {
    return [state.dialog.text, ...(state.dialog.allComponents?.map(component => component.text) ?? [])]
        .join(' ').replace(/\s+/g, ' ');
}

export function merlinsWaxPage(state: BotWorldState | null | undefined) {
    if (!state?.dialog.isOpen || state.dialog.isWaiting) return;
    const text = merlinsWaxText(state);
    if (/you pour insect repellent on the beehive/i.test(text) &&
        /bees leaving the hive|bees have already left/i.test(text)) return 'repelled';
    if (/you try to get some wax from the beehive/i.test(text)) return 'gather';
    if (/you get some wax from the hive|bees fly back to the hive/i.test(text)) return 'collected';
}

const countIn = (state: BotWorldState, id: number) => countItems(state.inventory, id);

async function reachMerlinsBeehive(ctx: QuestContext, tile: Hive, current: () => BotWorldState) {
    const { sdk } = ctx;
    if (tile !== merlinHives[0]) {
        await travel(ctx, tile[0], tile[1], 2);
        if (!atGroundTile(current(), tile, 2)) throw new Error('Could not approach beehive ' + tile);
        return;
    }
    for (const approach of hiveApproaches) {
        const before = await sdk.waitForTicks(1);
        current();
        if (hiveApproaches.some(tile => atGroundTile(before, tile))) return;
        try {
            if (atGroundTile(before, approach, 6)) {
                const movement = await sdk.sendWalk(approach[0], approach[1]);
                if (!movement.success) throw new Error(movement.message);
            } else {
                await travel(ctx, approach[0], approach[1], 0);
            }
            const landed = await sdk.waitForCondition(state => atGroundTile(state, approach), 3_400,
                { expectedTimeout: true });
            auditEvent('check', 'merlins-crystal-wax-approach', { approach, before: auditFrame(before), landed: auditFrame(landed) });
            return;
        } catch (error) {
            throwIfExecutionAborted();
            const fresh = await sdk.waitForTicks(1);
            if (!fresh.player || fresh.player.isDead || fresh.player.lifeId !== before.player?.lifeId) throw error;
            auditEvent('setback', 'merlins-crystal-wax-approach-retry', {
                approach, reason: String(error), before: auditFrame(before), after: auditFrame(fresh),
            });
        }
    }
    throw new Error("Could not verify an approach to the Merlin's Crystal beehive.");
}

export async function gatherWax(ctx: QuestContext, tile: Hive, current: () => BotWorldState) {
    const { sdk, bot } = ctx;
    questPhase('merlins-crystal-collect-wax', 'Collecting wax from the beehive');
    const initial = current();
    const empty = countIn(initial, emptyBucket), wax = countIn(initial, waxBucket);
    // A saved page can already be waiting for Continue. Do not walk away mid-exchange.
    if (!merlinsWaxPage(initial)) await reachMerlinsBeehive(ctx, tile, current);
    current();
    const swapped = (state: BotWorldState) =>
        countIn(state, emptyBucket) === empty - 1 && countIn(state, waxBucket) === wax + 1;
    let primed = false;
    for (let attempt = 1; attempt <= 12; attempt++) {
        const before = await sdk.waitForTicks(1);
        current();
        if (!before.player || before.player.isDead || before.player.lifeId !== initial.player?.lifeId) {
            throw new Error('Player life changed while collecting wax.');
        }
        if (swapped(before)) return before;
        try {
            const page = merlinsWaxPage(before);
            if (page === 'repelled' || page === 'gather') {
                if (page === 'repelled') primed = true;
                const chosen = await sdk.clickDialogByText(/^click here to continue$/i);
                auditEvent('check', 'merlins-crystal-wax-page', {
                    page, text: merlinsWaxText(before), success: chosen.success, reason: chosen.reason, state: auditFrame(before),
                });
                const after = current();
                if (swapped(after)) return after;
                if (!chosen.success && chosen.reason !== 'timeout') throw new Error(chosen.message);
                const observed = await sdk.waitForCondition(state => swapped(state) || !state.dialog.isWaiting &&
                    (!state.dialog.isOpen || state.dialog.pageId !== before.dialog.pageId), 3_000, { expectedTimeout: true });
                if (swapped(observed)) return observed;
                continue;
            }
            if (before.dialog.isWaiting) continue;
            if (before.dialog.isOpen || before.modalInterface !== -1) {
                throw new Error('Wax collection is waiting for the expected beehive dialogue.');
            }
            if (before.player.hp <= 2) {
                const food = sdk.getInventory().find(item => item.id !== 2309 && questFood.test(item.name));
                if (!food) throw new Error('More than two Hitpoints are required before the next beehive action.');
                const healed = await bot.eatFood(food);
                if (!healed.success) throw new Error(healed.message);
                continue;
            }
            const loc = await toolkitLoc(ctx, tile[0], tile[1], [68]);
            if (loc.reachable === false) throw new Error('The mapped beehive is currently unreachable.');
            const repellentItem = current().inventory.find(item => item.id === repellent);
            if (!repellentItem || countIn(current(), emptyBucket) !== empty || countIn(current(), waxBucket) !== wax) {
                throw new Error('The wax collection supplies changed before the action could be verified.');
            }
            const intent = primed ? 'take-from' : 'repel';
            const sent = primed ? await sdk.sendInteractLoc(loc.x, loc.z, loc.id, 1)
                : await sdk.sendUseItemOnLoc(repellentItem.slot, loc.x, loc.z, loc.id);
            auditEvent('check', 'merlins-crystal-wax-dispatch', {
                intent, hiveId: loc.id, tile: [loc.x, loc.z], success: sent.success, reason: sent.reason, state: auditFrame(before),
            });
            if (!sent.success && sent.reason !== 'timeout') throw new Error(sent.message);
            const stung = (state: BotWorldState) => state.gameMessages.some(message => message.tick >= before.tick &&
                message.type === 0 && !message.sender && beeSting.test(message.text));
            const observed = await sdk.waitForCondition(state => swapped(state) || !!merlinsWaxPage(state) || stung(state),
                3_400, { expectedTimeout: true });
            if (swapped(observed)) return observed;
            if (stung(observed) && !merlinsWaxPage(observed)) {
                primed = false;
                auditEvent('setback', 'merlins-crystal-wax-sting', { state: auditFrame(observed), attempt });
            }
        } catch (error) {
            throwIfExecutionAborted();
            if (swapped(current())) return current();
            if (attempt === 12 || !merlinsWaxPage(current()) && !current().dialog.isWaiting) throw error;
            auditEvent('setback', 'merlins-crystal-wax-retry', { attempt, reason: String(error), state: auditFrame(sdk.getState()) });
        }
    }
    throw new Error('The beehive did not produce a verified bucket of wax.');
}
