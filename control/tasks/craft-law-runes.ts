import { runScript } from '../../sdk/runner';
import { depositLoadoutSurplus } from './loadout';
import type { ActivityExplanation } from '../activity-explanation-contract';
import { auditEvent, auditFrame, auditOperation } from '../../sdk/audit-trace';
import { lawBatch, lawLevel, lawTalisman as talismanId } from '../../sdk/magic-training';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState, InventoryItem } from '../../sdk/types';
import { bankLocations, type Tile } from '../bank-locations';
import { reportTaskActivity } from '../dashboard-task-activity';
import { continueDialog, talkAt, travel, walk } from './quests/shared';
import { inGnomeStronghold, leaveGnomeStronghold } from './gnome-stronghold';
import { restockRunecraftSupply } from './runecrafting-supplies';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const essenceId = 1436;
const lawRuneId = 563;
const backpackSize = 28;
const bank = bankLocations.draynor;
const ruins = { x: 2858, z: 3380, id: 2459 };
const altar = { x: 2463, z: 4831, id: 2485 };
const portal = { x: 2464, z: 4817, id: 2472 };
const portSarim = { name: 'Port Sarim', monk: { x: 3047, z: 3235 }, plank: { x: 3048, z: 3232, id: 2413 } };
const entrana = { name: 'Entrana', monk: { x: 2835, z: 3335 }, plank: { x: 2834, z: 3333, id: 2415 } };

function count(items: ReadonlyArray<{ id: number; count: number }>, id: number) {
    return items.reduce((total, item) => item.id === id ? total + item.count : total, 0);
}

function near(player: Pick<NonNullable<BotWorldState['player']>, 'worldX' | 'worldZ'>, tile: Tile, radius: number) {
    return Math.max(Math.abs(player.worldX - tile.x), Math.abs(player.worldZ - tile.z)) <= radius;
}

function onEntrana(state: BotWorldState) {
    const p = state.player;
    return !!p && p.worldX >= 2800 && p.worldX < 2865 && p.worldZ >= 3320 && p.worldZ <= 3385;
}

function inLawTemple(state: BotWorldState) {
    const p = state.player;
    return !!p && p.level === 0 && Math.floor(p.worldX / 64) === 38 && Math.floor(p.worldZ / 64) === 75;
}

export async function craftLawRunes(ctx: ScriptContext, checkpoint?: TaskCheckpoint, batchSize?: number, explanation?: ActivityExplanation) {
    if (batchSize !== undefined && (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > lawBatch))
        throw new Error('Invalid Law rune batch size.');
    return runLawRoute(ctx, checkpoint, batchSize, explanation);
}

/** Recover an interrupted altar or ferry leg before looking for a mainland bank. */
export async function leaveLawRoute(ctx: ScriptContext) {
    const state = ctx.sdk.getState();
    if (state?.player && (inLawTemple(state) || onEntrana(state) ||
        (state.player.level === 1 && near(state.player, portSarim.plank, 12)))) {
        await runLawRoute(ctx, undefined, 'exit');
    }
}

async function runLawRoute(ctx: ScriptContext, checkpoint?: TaskCheckpoint, request?: number | 'exit', explanation?: ActivityExplanation) {
    const batchSize = typeof request === 'number' ? request : undefined;
    const { bot, sdk } = ctx;
    const current = () => {
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead) throw new Error('Law runecrafting needs a live, living player.');
        return state as BotWorldState & { player: NonNullable<BotWorldState['player']> };
    };
    const skill = (state: BotWorldState) => state.skills.find(entry => entry.name === 'Runecraft');
    const phase = (name: string, activity: string) => {
        reportTaskActivity(activity);
        auditEvent('phase', name, { rune: 'Law', state: auditFrame(current()) });
    };
    const observe = (predicate: (state: BotWorldState) => boolean, timeout = 12_000) =>
        sdk.waitForCondition(state => state.inGame && !!state.player && !state.player.isDead && predicate(state), timeout);
    const act = async <T extends { success: boolean; message: string }>(
        name: string, intent: string, details: object, action: () => Promise<T>,
    ) => auditOperation(name, intent, details, () => sdk.getState(), async () => {
        const result = await action();
        if (!result.success) throw new Error(`${intent}: ${result.message}`);
        return result;
    }, result => ({ outcome: 'complete', message: result.message }));

    if (request === 'exit') return returnToMainland();
    const level = skill(current())?.baseLevel;
    if (level === undefined) throw new Error('Waiting for live Runecraft stats.');
    if (level < lawLevel) throw new Error(`Crafting Law runes requires level ${lawLevel} Runecraft. Current level: ${level}.`);

    async function findLoc(target: Tile & { id: number }, label: string) {
        const matches = (loc: { id: number; x: number; z: number }) =>
            loc.id === target.id && near({ worldX: loc.x, worldZ: loc.z }, target, 2);
        const loc = current().nearbyLocs.find(matches) ?? (await sdk.scanNearbyLocs(32)).find(matches);
        if (!loc) throw new Error(`Could not find ${label} at ${target.x}, ${target.z}.`);
        return loc;
    }

    async function useLoc(target: Tile & { id: number }, label: string, arrived: (state: BotWorldState) => boolean) {
        const loc = await findLoc(target, label);
        await auditOperation('runecraft-law-transition', label, { id: loc.id, x: loc.x, z: loc.z }, () => sdk.getState(),
            () => sdk.interactUntil(async () => {
                const currentLoc = await findLoc(target, label);
                return sdk.sendInteractLoc(currentLoc.x, currentLoc.z, currentLoc.id, 1);
            }, arrived), state => ({ outcome: 'complete', state: auditFrame(state) }));
    }

    async function disembark(dock: typeof entrana) {
        if (current().player.level === 0) return;
        reportTaskActivity(`Crossing the gangplank onto ${dock.name}`);
        await walk(ctx, dock.plank.x, dock.plank.z, 2);
        await useLoc(dock.plank, `Disembark at ${dock.name}`,
            state => !!state.player && state.player.level === 0 && near(state.player, dock.plank, 10));
    }

    async function sail(from: typeof portSarim, to: typeof entrana) {
        phase('runecraft-law-ferry', `Taking the ferry from ${from.name} to ${to.name}`);
        await auditOperation('runecraft-law-sail', `Sail to ${to.name}`, { from: from.name, to: to.name }, () => sdk.getState(),
            async () => {
                const atDestination = (state: BotWorldState) => !!state.player && near(state.player, to.plank, 12);
                // If the guarded dialogue changed during crossing, the fresh
                // landing still tells us whether to disembark or retry.
                const observeArrival = () => observe(atDestination, 20_000);
                const ferryChoices = [/^yes.*ready to go/i];
                const talkToMonk = () =>
                    talkAt(ctx, from.monk.x, from.monk.z, /^monk of entrana$/i, ferryChoices, 10_000, reportTaskActivity);
                try {
                    let retrying = false;
                    let waitTicks = 3;
                    for (;;) {
                        try {
                            if (retrying && atDestination(current())) break;
                            if (retrying && sdk.getDialog()?.isOpen) await continueDialog(ctx, ferryChoices);
                            else await talkToMonk();
                            break;
                        } catch (error) {
                            if (!(error instanceof Error)
                                || !/^Cannot reach Monk of Entrana(?:: Stuck at \(\d+, \d+\): the same route made no lasting progress\.)?$/.test(error.message)) {
                                throw error;
                            }
                            reportTaskActivity(`Waiting to retry the Monk of Entrana at ${from.name}`);
                            auditEvent('setback', 'runecraft-law-ferry-approach-retry', { dock: from.name, message: error.message, waitTicks });
                            await sdk.waitForTicks(waitTicks);
                            waitTicks = Math.min(waitTicks * 2, 128);
                            retrying = true;
                        }
                    }
                    const arrived = await observeArrival();
                    await continueDialog(ctx);
                    return arrived;
                } catch (error) {
                    if (!(error instanceof Error) || error.message !== 'Dialogue changed before the click; read fresh state and choose again') throw error;
                    const arrived = await observeArrival();
                    auditEvent('milestone', 'runecraft-law-ferry-dialogue-recovered', { dock: to.name, state: auditFrame(arrived) });
                    return arrived;
                }
            }, state => ({ outcome: 'complete', state: auditFrame(state) }));
        await disembark(to);
    }

    async function returnToMainland() {
        if (inLawTemple(current())) {
            phase('runecraft-exit', 'Leaving the Law temple through the portal');
            await bot.dismissBlockingUI();
            // The portal interaction routes to its approach tiles before dispatching.
            await useLoc(portal, 'Use the Law temple exit', onEntrana);
        }
        if (onEntrana(current())) {
            await disembark(entrana);
            await sail(entrana, portSarim);
        } else if (current().player.level === 1 && near(current().player, portSarim.plank, 12)) {
            await disembark(portSarim);
        }
    }

    async function openBank() {
        if (current().bank.isOpen) return;
        await act('runecraft-law-open-bank', 'Open Draynor Bank', bank, () => bot.openBank());
        if (!current().bank.isOpen) throw new Error('Draynor Bank opening was not confirmed.');
    }

    async function closeBank() {
        if (current().bank.isOpen) await act('runecraft-law-close-bank', 'Close the bank', {}, () => bot.closeBank());
    }

    async function deposit(item: InventoryItem, amount = -1) {
        const before = count(current().inventory, item.id);
        const expected = amount === -1 ? 0 : before - amount;
        await act('runecraft-law-deposit', `Bank ${item.name}`, { id: item.id, amount: before - expected },
            () => bot.depositItem(item, amount));
        if (count(current().inventory, item.id) !== expected) throw new Error(`Banking ${item.name} was not confirmed.`);
    }

    async function depositOtherItems() {
        await depositLoadoutSurplus(ctx, id => id === talismanId || id === essenceId ? Infinity : 0, current, () => current().inventory);
    }

    function verifyLoadout() {
        const { inventory, equipment, bank: bankState } = current();
        if (bankState.isOpen || equipment.length || count(inventory, talismanId) !== 1 || !count(inventory, essenceId)
            || inventory.some(item => item.id !== talismanId && item.id !== essenceId)) {
            throw new Error('Entrana loadout must be unequipped and carry only one Law talisman and rune essence.');
        }
    }

    async function restock() {
        phase('runecraft-bank', 'Banking equipment and supplies at Draynor Bank');
        if (current().player.level !== 0 || !near(current().player, bank, 4)) {
            await closeBank();
            await travel(ctx, bank.x, bank.z);
        }
        if (current().player.level !== 0 || !near(current().player, bank, 4)) throw new Error('Draynor Bank arrival was not confirmed.');
        await openBank();
        try {
            await depositOtherItems();
            const extra = count(current().inventory, essenceId) - (batchSize ?? lawBatch);
            if (extra > 0) await deposit(current().inventory.find(item => item.id === essenceId)!, extra);
            const talismans = count(current().inventory, talismanId);
            if (talismans > 1) await deposit(current().inventory.find(item => item.id === talismanId)!, talismans - 1);
            const equipped = [...current().equipment];
            const needed = Math.max(0, current().inventory.length + equipped.length - backpackSize);
            if (needed) await deposit(current().inventory.find(item => item.id === essenceId)!, needed);
            if (equipped.length) {
                await closeBank();
                for (const item of equipped) {
                    await act('runecraft-law-unequip', `Remove ${item.name}`, { id: item.id, slot: item.slot }, () => bot.unequipItem(item));
                    if (current().equipment.some(entry => entry.slot === item.slot)) throw new Error(`${item.name} is still equipped.`);
                }
                await openBank();
                await depositOtherItems();
            }
            const stock = current().bank.items.find(item => item.id === essenceId);
            if (!stock?.count && !count(current().inventory, essenceId)) {
                auditEvent('milestone', 'runecraft-essence-exhausted', { essence: 0, bankEssence: 0 });
                reportTaskActivity('Finished at Draynor Bank after using all rune essence');
                return false;
            }
            const talisman = await restockRunecraftSupply(ctx, {
                id: talismanId, name: 'Law talisman', target: 1, state: current,
                makeSpace: () => deposit(current().inventory.find(item => item.id === essenceId)!, 1),
                withdraw: (item, amount) => act('runecraft-law-withdraw-talisman', 'Withdraw the Law talisman', { id: talismanId },
                    () => bot.withdrawItem(item, amount, { asNote: false })),
            });
            if (talisman.shortage) throw new Error('No Law talisman in the backpack or Draynor bank.');
            await restockRunecraftSupply(ctx, {
                id: essenceId, name: 'Rune essence', target: batchSize ?? lawBatch, state: current,
                withdraw: (item, amount) => act('runecraft-law-withdraw-essence', 'Withdraw unnoted rune essence', { amount },
                    () => bot.withdrawItem(item, amount, { asNote: false })),
            });
        } finally {
            await closeBank();
        }
        verifyLoadout();
        auditEvent('milestone', 'runecraft-law-loadout-verified', {
            bank: bank.name, worn: 0, talismans: 1, essence: count(current().inventory, essenceId),
        });
        return true;
    }

    await closeBank();
    if (current().player.level === 0 && inGnomeStronghold(ctx)) {
        phase('runecraft-leave-gnome-stronghold', 'Leaving the Gnome Stronghold through its gate');
        await leaveGnomeStronghold(ctx);
    }
    for (;;) {
        await returnToMainland();
        if (!await restock()) return;
        await checkpoint?.();
        verifyLoadout();
        await sail(portSarim, entrana);
        phase('runecraft-enter', 'Walking to the Law ruins on Entrana');
        await walk(ctx, ruins.x, ruins.z, 4);
        const target = await findLoc(ruins, 'the Law ruins');
        const talisman = current().inventory.find(item => item.id === talismanId)!;
        reportTaskActivity('Entering the Law temple with the Law talisman');
        await auditOperation('runecraft-law-enter', 'Use the Law talisman on the ruins', { id: target.id }, () => sdk.getState(),
            async () => {
                const sent = await sdk.sendUseItemOnLoc(talisman.slot, target.x, target.z, target.id);
                if (!sent.success) throw new Error(sent.message);
                return observe(inLawTemple);
            }, state => ({ outcome: 'complete', state: auditFrame(state) }));

        phase('runecraft-craft', 'Crafting Law runes at the Law altar');
        const shrine = await findLoc(altar, 'the Law altar');
        const before = current();
        const held = count(before.inventory, essenceId);
        const runes = count(before.inventory, lawRuneId);
        const xp = skill(before)!.experience;
        const after = await auditOperation('craft-runes', 'Craft and verify a batch of Law runes', { id: shrine.id, essence: held },
            () => sdk.getState(), async () => {
                const sent = await sdk.sendInteractLoc(shrine.x, shrine.z, shrine.id, 1);
                if (!sent.success) throw new Error(sent.message);
                return observe(next => count(next.inventory, essenceId) === 0
                    && count(next.inventory, lawRuneId) > runes && (skill(next)?.experience ?? 0) > xp);
            }, state => ({ outcome: 'complete', state: auditFrame(state) }));
        auditEvent('milestone', 'runecraft-batch-confirmed', {
            rune: 'Law', explanation, essenceUsed: held, runesCrafted: count(after.inventory, lawRuneId) - runes,
            xpGained: skill(after)!.experience - xp, level: skill(after)!.baseLevel,
        });
        // The altar can silently discard the exit interaction during its crafting delay.
        await sdk.waitForTicks(4);
        if (batchSize !== undefined) {
            await returnToMainland();
            return;
        }
    }
}

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to start Law runecrafting');
    return runScript(withTaskUpdateCheckpoints(craftLawRunes), { connection, printState: !connection });
}

if (import.meta.main) await runFleetTask();
