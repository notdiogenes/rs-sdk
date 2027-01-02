import { runScript } from '../../sdk/runner';
import { explainRune } from '../activity-explanations';
import { auditEvent, auditFrame, auditOperation } from '../../sdk/audit-trace';
import { mindRunecraftLevel, runeEssence as essenceId, strikeRunes, type StrikeRune } from '../../sdk/strike-runes';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState, NearbyLoc } from '../../sdk/types';
import { reportTaskActivity } from '../dashboard-task-activity';
import { bankLocations } from '../bank-locations';
import { depositLoadoutSurplus } from './loadout';
import { restockRunecraftSupply } from './runecrafting-supplies';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

const bodyLevel = 20;
const backpackSize = 28;
// The client publishes integer XP. The hosted curve reaches level 20 at 3,105 XP.
const level20Xp = 3105;
const airXp = 5;

// runecraft.dbrow and loc.pack use 64-tile map squares and concrete location IDs.
const air = {
    name: 'Air', ...strikeRunes.air, ruins: 2452, altar: 2478, portal: 2465,
    outside: { x: 2985, z: 3292 }, square: { x: 44, z: 75 },
};
const mind = {
    name: 'Mind', ...strikeRunes.mind, ruins: 2453, altar: 2479, portal: 2466,
    outside: { x: 2982, z: 3514 }, square: { x: 43, z: 75 },
};
const body = {
    name: 'Body', rune: 559, talisman: 1446, ruins: 2457, altar: 2483, portal: 2470,
    outside: { x: 3053, z: 3445 }, square: { x: 39, z: 75 },
};
type Rune = typeof body;

function count(items: ReadonlyArray<{ id: number; count: number }>, id: number) {
    return items.reduce((sum, item) => item.id === id ? sum + item.count : sum, 0);
}

function runecraft(state: BotWorldState) {
    const skill = state.skills.find(entry => entry.name === 'Runecraft');
    if (!skill?.baseLevel || !Number.isFinite(skill.experience)) throw new Error('Waiting for live Runecraft stats.');
    return skill;
}

function near(state: BotWorldState, target: { x: number; z: number }, distance: number) {
    const p = state.player;
    return !!p && p.level === 0 && Math.max(Math.abs(p.worldX - target.x), Math.abs(p.worldZ - target.z)) <= distance;
}

function inTemple(state: BotWorldState, rune: Rune) {
    const p = state.player;
    return !!p && p.level === 0 && Math.floor(p.worldX / 64) === rune.square.x
        && Math.floor(p.worldZ / 64) === rune.square.z;
}

export async function craftBodyRunes(ctx: ScriptContext, checkpoint?: TaskCheckpoint, goal = 99) {
    return craftRunes(ctx, checkpoint, goal);
}

/** Dedicated Air training: retain the same temple route at every level. */
export async function craftAirRunes(ctx: ScriptContext, checkpoint?: TaskCheckpoint, goal = 99) {
    return craftRunes(ctx, checkpoint, goal, undefined, true);
}

/** A supply caller loads only the essence to bind and keeps the output after exiting. */
export async function craftRuneBatch(ctx: ScriptContext, kind: StrikeRune, checkpoint?: TaskCheckpoint, order?:Record<string,unknown>) {
    return craftRunes(ctx, checkpoint, kind === 'air' ? air : mind, order);
}

/** A resumed Magic goal may already own the output while still inside an altar. */
export async function leaveStrikeTemple(ctx: ScriptContext) {
    const state = ctx.sdk.getState();
    if (state && (inTemple(state, air) || inTemple(state, mind))) await craftRunes(ctx, undefined, 'exit');
}

async function craftRunes(ctx: ScriptContext, checkpoint: TaskCheckpoint | undefined, request: number | Rune | 'exit', order?:Record<string,unknown>, airOnly = false) {
    const batch = typeof request === 'object' ? request : undefined;
    const { bot, sdk } = ctx;
    reportTaskActivity('Preparing to craft runes');
    const current = () => {
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead) throw new Error('Runecrafting needs a live, living player.');
        return state;
    };
    const phase = (name: string, rune: Rune) => auditEvent('phase', name, {
        rune: rune.name, level: runecraft(current()).baseLevel, state: auditFrame(current()),
    });
    const act = async <T extends { success: boolean; message: string }>(
        name: string, intent: string, parameters: object, action: () => Promise<T>,
    ) => {
        const result = await auditOperation(name, intent, parameters, () => sdk.getState(), action,
            value => ({ outcome: value.success ? 'complete' : 'failed', message: value.message }));
        if (!result.success) throw new Error(`${intent}: ${result.message}`);
        return result;
    };

    async function travel(target: { x: number; z: number }, radius: number, name: string) {
        if (near(current(), target, radius)) return;
        reportTaskActivity(`Walking to ${name}`);
        await act('walk-to-runecraft-waypoint', `Reach ${name}`, target,
            () => bot.travelTo({ ...target, level: 0 }, { tolerance: radius }));
        if (!near(current(), target, radius)) throw new Error(`Arrival at ${name} was not verified.`);
    }

    async function location(id: number, label: string): Promise<NearbyLoc> {
        const visible = current().nearbyLocs.find(loc => loc.id === id);
        const target = visible ?? (await sdk.scanNearbyLocs(32)).find(loc => loc.id === id);
        if (!target) throw new Error(`${label} is not visible near the expected tile.`);
        return target;
    }

    async function observe(name: string, predicate: (state: BotWorldState) => boolean) {
        try {
            return await sdk.waitForCondition(state => state.inGame && !!state.player && !state.player.isDead && predicate(state), 12_000);
        } catch {
            auditEvent('setback', 'runecraft-effect-unconfirmed', { effect: name, after: auditFrame(sdk.getState()) });
            throw new Error(`The game did not confirm ${name}.`);
        }
    }

    async function exit(rune: Rune) {
        phase('runecraft-exit', rune);
        reportTaskActivity(`Leaving the ${rune.name} temple through the portal`);
        const label = `${rune.name} exit portal`;
        await auditOperation('use-runecraft-portal', `Use the ${rune.name} temple exit`, { id: rune.portal }, () => sdk.getState(),
            () => sdk.interactUntil(async () => {
                const portal = await location(rune.portal, label);
                const use = portal.optionsWithIndex.find(option => /^use$/i.test(option.text));
                if (!use) throw new Error(`No Use option on the ${label}.`);
                return sdk.sendInteractLoc(portal.x, portal.z, portal.id, use.opIndex);
            }, state => near(state, rune.outside, 12)), state => ({ outcome: 'complete', state: auditFrame(state) }));
    }

    async function closeBank() {
        if (!current().bank.isOpen) return;
        await act('close-runecraft-bank', 'Close the bank', {}, () => bot.closeBank());
    }

    const airNeeded = (state: BotWorldState) => Math.max(1, Math.ceil((level20Xp - runecraft(state).experience) / airXp));

    async function openRunecraftBank(rune: Rune) {
        phase('runecraft-bank', rune);
        if (airOnly && current().bank.isOpen && !near(current(), bankLocations.falador, 4)) await closeBank();
        if (!current().bank.isOpen) {
            const useDraynor = rune === air && near(current(), air.outside, 25);
            const destination = airOnly ? bankLocations.falador : useDraynor ? bankLocations.draynor : bankLocations.west;
            const bankName = destination.name;
            await travel(destination, 4, bankName);
            reportTaskActivity(`Opening ${bankName}`);
            await act('open-runecraft-bank', `Open ${bankName}`, {}, () => bot.openBank());
        }
        if (!current().bank.isOpen || (airOnly && !near(current(), bankLocations.falador, 4)))
            throw new Error('Bank access was not verified.');
    }

    async function bankCraftedRunes() {
        for (const product of [air, body]) {
            const runes = current().inventory.find(item => item.id === product.rune);
            if (!runes) continue;
            reportTaskActivity(`Banking ${product.name} runes`);
            await act('deposit-crafted-runes', `Deposit ${product.name} runes`, { id: product.rune, count: runes.count },
                () => bot.depositItem(runes, -1));
            await observe(`${product.name} rune deposit`, next => !count(next.inventory, product.rune));
        }
    }

    async function restock(rune: Rune) {
        try {
            await openRunecraftBank(rune);
            await bankCraftedRunes();
            if (airOnly) await depositLoadoutSurplus(ctx, id => id === essenceId ? Infinity : id === air.talisman ? 1 : 0, undefined, () => current().inventory);
            const supplies = current();
            const hasEssence = count(supplies.inventory, essenceId) > 0 || count(supplies.bank.items, essenceId) > 0;
            if (hasEssence) {
                const talisman = await restockRunecraftSupply(ctx, {
                    id: rune.talisman, name: `${rune.name} talisman`, target: 1, state: current,
                    makeSpace: airOnly ? async () => {
                        const essence = current().inventory.find(item => item.id === essenceId);
                        if (essence) await act('deposit-surplus-essence', 'Make room for the Air talisman', { amount: 1 },
                            () => bot.depositItem(essence, 1));
                    } : undefined,
                    withdraw: (item, amount) => {
                        reportTaskActivity(`Withdrawing the ${rune.name} talisman`);
                        return act('withdraw-runecraft-talisman', `Withdraw a ${rune.name} talisman`, { id: rune.talisman },
                            () => bot.withdrawItem(item, amount, { asNote: false }));
                    },
                });
                if (talisman.shortage) throw new Error(`No usable ${rune.name} talisman in the backpack or bank.`);
            }
            if (rune === body) {
                const airTalisman = current().inventory.find(item => item.id === air.talisman);
                if (airTalisman) {
                    reportTaskActivity('Returning the Air talisman to the bank');
                    await act('deposit-air-talisman', 'Bank the Air talisman after the bootstrap', { id: air.talisman },
                        () => bot.depositItem(airTalisman, -1));
                }
            }
            const carried = count(current().inventory, essenceId);
            const needed = rune === air && !airOnly ? airNeeded(current()) : backpackSize;
            if (rune === air && !airOnly && carried > needed) {
                const essence = current().inventory.find(item => item.id === essenceId)!;
                reportTaskActivity('Banking spare rune essence');
                await act('deposit-surplus-essence', 'Save essence beyond the Air rune bootstrap', { amount: carried - needed },
                    () => bot.depositItem(essence, carried - needed));
            }
            const essence = await restockRunecraftSupply(ctx, {
                id: essenceId, name: 'Rune essence', target: needed, state: current,
                withdraw: (stock, amount) => {
                    reportTaskActivity(`Withdrawing rune essence for ${rune.name} runes`);
                    return act('withdraw-rune-essence', 'Withdraw rune essence', { amount, stock: stock.count },
                        () => bot.withdrawItem(stock, amount, { asNote: false }));
                },
            });
            if (!essence.count) {
                if (count(current().bank.items, essenceId)) throw new Error('The backpack has no space for unnoted rune essence.');
                reportTaskActivity('Finishing the runecrafting trip at the bank');
                auditEvent('milestone', 'runecraft-essence-exhausted', { essence: 0, bankEssence: 0 });
                await closeBank();
                return false;
            }
            auditEvent('milestone', 'runecraft-bank-loaded', {
                rune: rune.name, essence: count(current().inventory, essenceId), bankEssence: count(current().bank.items, essenceId),
            });
        } catch (error) {
            await closeBank().catch(() => {});
            throw error;
        }
        await closeBank();
        return true;
    }

    let clearedMindWarning = false;
    let initialBankCheck = airOnly;
    for (;;) {
        const state = current();
        const level = runecraft(state).baseLevel;
        const rune = batch ?? (airOnly || level < bodyLevel ? air : body);
        const temple = [air, mind, body].find(candidate => inTemple(state, candidate));
        if (request === 'exit') {
            if (temple) await exit(temple);
            return;
        }
        if (typeof request === 'number' && level >= request) {
            if (temple) await exit(temple);
            if ([air, body].some(product => count(current().inventory, product.rune))) {
                try {
                    await openRunecraftBank(rune);
                    await bankCraftedRunes();
                } finally {
                    await closeBank();
                }
            }
            return;
        }
        const essence = count(state.inventory, essenceId);
        const surplus = !batch && !airOnly && rune === air && essence > airNeeded(state);
        if (batch && (!essence || (!temple && !count(state.inventory, rune.talisman)) || (rune === mind && level < mindRunecraftLevel)))
            throw new Error(`Missing ${rune.name} runecrafting supplies or level.`);
        if (temple && (temple !== rune || !essence || surplus)) {
            await exit(temple);
            continue;
        }
        if (!temple) {
            if (initialBankCheck || !essence || !count(state.inventory, rune.talisman) || surplus) {
                initialBankCheck = false;
                if (!await restock(rune)) {
                    return;
                }
            } else await closeBank();
            // The backpack is ready and the bank is closed before travel.
            await checkpoint?.();
            phase('runecraft-enter', rune);
            await travel(rune.outside, 4, `the ${rune.name} ruins`);
            reportTaskActivity(`Entering the ${rune.name} temple with the ${rune.name} talisman`);
            const ruins = await location(rune.ruins, `${rune.name} ruins`);
            const talisman = current().inventory.find(item => item.id === rune.talisman);
            if (!talisman) throw new Error(`${rune.name} talisman is missing before temple entry.`);
            // This SDK helper observes general action feedback. The map-square change confirms entry.
            const entered = await bot.useItemOnLoc(talisman, ruins, { timeout: 5500 });
            auditEvent('action', 'use-runecraft-talisman', { rune: rune.name, id: ruins.id, success: entered.success, message: entered.message });
            // The first approach to the Mind ruins can queue a warning that stops
            // the talisman action. Only retry after observing and closing that modal.
            const entry = await observe(`${rune.name} temple entry`, next =>
                inTemple(next, rune) || (rune === mind && next.modalInterface === 1908));
            if (!inTemple(entry, rune)) {
                if (clearedMindWarning || !near(current(), mind.outside, 6))
                    throw new Error('Mind temple entry interrupted by the Wilderness warning.');
                clearedMindWarning = true;
                auditEvent('setback', 'mind-ruins-warning', { state: auditFrame(entry) });
                if (current().modalInterface === 1908) await sdk.sendCloseModal();
                await observe('Mind ruins warning closed', next => next.modalInterface !== 1908);
                continue;
            }
        }
        phase('runecraft-craft', rune);
        reportTaskActivity(`Crafting ${rune.name} runes at the ${rune.name} altar`);
        const altar = await location(rune.altar, `${rune.name} altar`);
        const before = current();
        const beforeStock = count(before.inventory, essenceId);
        const beforeRunes = count(before.inventory, rune.rune);
        const beforeXp = runecraft(before).experience;
        const after = await auditOperation('craft-runes', `Craft ${rune.name} runes and verify the batch`,
            { id: altar.id, x: altar.x, z: altar.z, essence: beforeStock }, () => sdk.getState(), async () => {
                const result = await bot.interactLoc(altar, /^craft-rune$/i);
                if (!result.success) throw new Error(`Craft ${rune.name} runes: ${result.message}`);
                return observe(`${rune.name} rune crafting`, next => count(next.inventory, essenceId) < beforeStock
                    && count(next.inventory, rune.rune) > beforeRunes && runecraft(next).experience > beforeXp);
            }, next => ({
                outcome: 'complete', essenceUsed: beforeStock - count(next.inventory, essenceId),
                runesCrafted: count(next.inventory, rune.rune) - beforeRunes, xpGained: runecraft(next).experience - beforeXp,
            }));
        const receipt = {
            rune: rune.name, essenceUsed: beforeStock - count(after.inventory, essenceId),
            runesCrafted: count(after.inventory, rune.rune) - beforeRunes,
            xpGained: runecraft(after).experience - beforeXp, level: runecraft(after).baseLevel,
        };
        auditEvent('milestone', 'runecraft-batch-confirmed', {
            ...receipt, explanation:order && explainRune(rune.name,order,receipt),
        });
        // All rune altars award runes and XP before the four-tick action delay clears.
        await sdk.waitForTicks(4);
        if (batch) {
            await bot.dismissBlockingUI();
            await exit(batch);
            return;
        }
    }
}

export function runFleetTask(connection?: ScriptContext) {
    reportTaskActivity('Connecting to the game to start runecrafting');
    return runScript(withTaskUpdateCheckpoints(craftBodyRunes), { connection, printState: !connection });
}

if (import.meta.main) await runFleetTask();
