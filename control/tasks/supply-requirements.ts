import { countItems } from '../../sdk/action-quantity';
import { auditEnabled, auditEvent, auditOperation } from '../../sdk/audit-trace';
import { throwIfExecutionAborted, withExecutionDeadline } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { nextRequirement, type RequirementPath, type RequirementSource } from '../requirements';
import { adventure } from './adventure';
import { gatherOre } from './gather-ore';
import { groundItem, lootFromNpc, prepareQuestStep, travel } from './quests/shared';
import { questFood } from './quests/quest-combat';
import { trainCows } from './train-cows';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

const coins = 995;
const bronze = 2349;
const copper = 436;
const tin = 438;
const bronzePickaxe = 1265;
export const miningPickaxes = [
    { id: 1275, level: 41, name: 'Rune pickaxe' }, { id: 1271, level: 31, name: 'Adamant pickaxe' },
    { id: 1273, level: 21, name: 'Mithril pickaxe' }, { id: 1269, level: 6, name: 'Steel pickaxe' },
    { id: 1267, level: 1, name: 'Iron pickaxe' }, { id: bronzePickaxe, level: 1, name: 'Bronze pickaxe' },
] as const;

type Supply = { item: number; count: number } | 'pickaxe' | 'dwarf-readiness';
type Withdrawal = { id: number; name: string; count: number };
type Options = {
    withdraw?: false | ((items: readonly Withdrawal[], slots: number, any?: boolean) => Promise<void>);
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
};
type Work = (stop: () => boolean) => Promise<void>;
type Source = RequirementSource<Supply, Work> & { timeout?: number };
type SourceFailure = { reason: string; message: string };

class SupplySourceError extends Error {
    constructor(readonly reason: 'out-of-stock' | 'insufficient-coins', message: string) {
        super(message);
    }
}

const names: Record<number, string> = {
    [coins]: 'Coins', [bronze]: 'Bronze bar', [copper]: 'Copper ore', [tin]: 'Tin ore',
    ...Object.fromEntries(miningPickaxes.map(pick => [pick.id, pick.name])),
};
const item = (id: number, count = 1): Supply => ({ item: id, count });
const key = (goal: Supply) => typeof goal === 'string' ? goal : String(goal.item);
const label = (goal: Supply) => typeof goal === 'string' ? goal : `${goal.count} × ${names[goal.item]}`;
const sourceKey = (goal: Supply, source: string) => `${key(goal)}:${source}`;
const describePath = (path: RequirementPath<Supply>) => path.map(({ goal, source }) => ({
    need: label(goal), itemId: typeof goal === 'object' ? goal.item : undefined, source,
}));
const dwarfCombat = 25;
const dwarfHp = 16;
const furnaces = [[3226, 3255], [3272, 3185], [2975, 3368]] as const;

export function eligibleMiningPickaxes(state: BotWorldState) {
    const mining = state.skills.find(skill => skill.name === 'Mining');
    const level = mining?.level ?? mining?.baseLevel ?? 1;
    return miningPickaxes.filter(pick => pick.level <= level);
}

export function carriedMiningPickaxe(state: BotWorldState) {
    return eligibleMiningPickaxes(state).find(pick =>
        state.inventory.some(entry => entry.id === pick.id) || state.equipment.some(entry => entry.id === pick.id));
}

export async function ensureMiningPickaxe(ctx: ScriptContext, options?: Options) {
    await ensureSupply(ctx, 'pickaxe', options);
    return carriedMiningPickaxe(ctx.sdk.getState()!)!.id;
}

export function ensureBronzeBar(ctx: ScriptContext, options?: Options, target = 1) {
    return ensureSupply(ctx, item(bronze, target), options);
}

async function ensureSupply(ctx: ScriptContext, goal: Supply, options: Options = {}) {
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const current = sdk.getState();
        if (!current?.inGame || !current.player || current.player.isDead || current.player.lifeId !== life ||
            sdk.getStateAge() > 10_000) throw new Error('Supply recovery requires fresh state from the same living player.');
        return current as BotWorldState & { player: NonNullable<BotWorldState['player']> };
    }
    const count = (id: number) => countItems(state().inventory, id);
    const remaining = (need: Supply) => {
        if (need === 'pickaxe') return Number(!carriedMiningPickaxe(state()));
        if (need === 'dwarf-readiness') {
            const { player } = state();
            return Math.max(0, dwarfCombat - player.combatLevel) + Math.max(0, dwarfHp - player.maxHp);
        }
        return Math.max(0, need.count - count(need.item));
    };
    const met = (need: Supply) => remaining(need) === 0;
    const failed = new Map<string, SourceFailure>();
    const reportedSkips = new Set<string>();
    const root = { goal: label(goal) };
    let permitTraining = false;
    const withdraw = options.withdraw === undefined
        ? (items: readonly Withdrawal[], slots: number, any?: boolean) =>
            prepareQuestStep(ctx, { slots, withdraw: items, keep: /.*/, withdrawAny: any })
        : options.withdraw;

    function bank(id: number, target: number): Source[] {
        if (withdraw === false) return [];
        return [{ id: 'bank', work: () => withdraw([{ id, count: target, name: names[id]! }], id === coins ? Number(count(coins) === 0) : target - count(id)) }];
    }

    async function buy(id: number, x: number, z: number, shopkeeper: RegExp, reserve: number) {
        await options.beforeTravel?.();
        await travel(ctx, x, z, 3);
        const opened = await bot.openShop(shopkeeper);
        if (!opened.success) throw new Error(opened.message);
        try {
            const stock = state().shop.shopItems.find(entry => entry.id === id && entry.count > 0);
            if (!stock) throw new SupplySourceError('out-of-stock', `${names[id]} is out of stock.`);
            const price = Math.max(1, stock.buyPrice || stock.baseCost * 3);
            if (count(coins) < price + reserve) {
                throw new SupplySourceError('insufficient-coins', `Need ${price + reserve} coins to buy ${names[id]}.`);
            }
            const before = count(id);
            const result = await bot.buyFromShop(stock, 1);
            if (count(id) === before && !result.success) throw new Error(result.message);
        } finally {
            await bot.closeShop();
        }
    }

    async function recoverForDwarves() {
        if (state().player.hp >= dwarfHp) return;
        const food = sdk.findInventoryItem(questFood);
        if (food) await bot.eatFood(food);
        await sdk.waitForCondition(next => next.player?.lifeId !== life || !!next.player?.isDead ||
            (next.player?.hp ?? 0) >= dwarfHp, 120_000);
        state();
    }

    function dwarfDrop(id: number, target: number): Source {
        return { id: 'dwarf-drop', requires: ['dwarf-readiness'], timeout: 180_000, work: async stop => {
            await options.beforeTravel?.();
            await lootFromNpc(ctx, new RegExp(`^${names[id]}$`, 'i'), /^Dwarf$/i, 2999, 3449, target, {
                stop, beforeAttack: recoverForDwarves,
                itemId: id, priorityItemId: typeof goal === 'object' && goal.item === bronze && id !== bronze ? bronze : undefined,
            });
        } };
    }

    function sources(need: Supply): Source[] {
        if (need === 'dwarf-readiness') {
            if (!permitTraining) return [];
            const hp = state().player.maxHp;
            return [{ id: hp < dwarfHp ? 'train-hitpoints' : 'train-melee', timeout: 480_000, work: async () => {
                await options.beforeTravel?.();
                if (hp < dwarfHp) await adventure(ctx, options.checkpoint).trainHitpoints(dwarfHp);
                else await trainCows(ctx, options.checkpoint, {
                    type: 'melee-levels', levels: { Attack: 25, Strength: 25, Defence: 20, Hitpoints: 20 }, style: 'Balanced',
                });
            } }];
        }

        if (need === 'pickaxe') {
            const picks = eligibleMiningPickaxes(state());
            const banked: Source[] = withdraw === false ? [] : [{
                id: 'bank', work: () => withdraw(picks.map(pick => ({ id: pick.id, name: pick.name, count: 1 })), 1, true),
            }];
            const ground: Source = { id: 'pickaxe-spawn', timeout: 90_000, work: async stop => {
                await options.beforeTravel?.();
                let lastError: unknown;
                for (const [x, z] of [[2963, 3216], [3081, 3429], [3009, 3342]] as const) {
                    if (stop()) return;
                    try {
                        await groundItem(ctx, /^bronze pickaxe$/i, x, z);
                    } catch (error) {
                        state();
                        lastError = error;
                    }
                }
                if (!stop()) throw lastError;
            } };
            const purchase: Source = { id: 'bob', requires: [item(coins, 12)], work: () => buy(bronzePickaxe, 3231, 3203, /^Bob$/i, 0) };
            return [...banked, ground, purchase, dwarfDrop(bronzePickaxe, 1)];
        }

        const { item: id, count: target } = need;
        const banked = bank(id, target);
        switch (id) {
            case coins:
                return [...banked, { id: 'pickpocket-men', timeout: 180_000, work: async stop => {
                    await options.beforeTravel?.();
                    await adventure(ctx, options.checkpoint).pickpocket('men', false, { coins: target, stop });
                } }];
            case copper:
            case tin:
                return [...banked, { id: 'mine', requires: ['pickaxe'], timeout: 180_000, work: async stop => {
                    await options.beforeTravel?.();
                    await gatherOre(ctx, id === copper ? 'copper' : 'tin', target, stop);
                } }, dwarfDrop(id, target)];
            case bronze: {
                const reserve = state().player.worldX < 3268 ? 10 : 0;
                const oreSlots = 28 - state().inventory.length + count(copper) + count(tin);
                const batch = Math.min(target - count(bronze), Math.max(1, Math.floor(oreSlots / 2)));
                const purchase: Source = {
                    id: 'shantay', requires: [item(coins, 16 + reserve)],
                    work: () => buy(bronze, 3304, 3124, /^Shantay$/i, reserve),
                };
                const smelt: Source = { id: 'smelt', requires: [item(copper, batch), item(tin, batch)], work: async stop => {
                    await options.beforeTravel?.();
                    const { worldX, worldZ } = state().player;
                    const distance = ([x, z]: readonly [number, number]) => Math.max(Math.abs(x - worldX), Math.abs(z - worldZ));
                    let feedback = 'No furnace available';
                    for (const [x, z] of [...furnaces].sort((a, b) => distance(a) - distance(b))) {
                        if (stop() || !count(copper) || !count(tin)) return;
                        try {
                            await travel(ctx, x, z, 2);
                            const furnace = (await sdk.scanNearbyLocs(8)).find(loc => loc.id === 2781 && loc.x === x && loc.z === z);
                            if (!furnace) continue;
                            for (let remaining = batch; remaining > 0 && !stop(); remaining--) {
                                const ore = state().inventory.find(entry => entry.id === copper);
                                if (!ore || !count(tin)) return;
                                const before = count(bronze);
                                const action = await bot.useItemOnLoc(ore, furnace);
                                feedback = action.message;
                                if (stop()) return;
                                await sdk.waitForCondition(() => count(bronze) > before, 8_000, { expectedTimeout: true });
                                if (count(bronze) <= before) return;
                            }
                            return;
                        } catch (error) {
                            state();
                            feedback = error instanceof Error ? error.message : String(error);
                        }
                    }
                    throw new Error(feedback);
                } };
                const readyToBuy = count(coins) >= 16 + reserve && !(met(item(copper, batch)) && met(item(tin, batch)));
                return [...banked, ...(readyToBuy ? [purchase, smelt] : [smelt, purchase]), dwarfDrop(bronze, target)];
            }
            default:
                return banked;
        }
    }

    let retryMaterials = false;

    function plan() {
        return nextRequirement<Supply, Source>(goal, {
            key, met, sources,
            unavailable: (need, source) => failed.has(sourceKey(need, source.id)),
            onSkip: auditEnabled ? (path, reason) => {
                const leaf = path.at(-1);
                const prior = leaf?.source === undefined ? undefined : failed.get(sourceKey(leaf.goal, leaf.source));
                const detail = {
                    path: describePath(path),
                    reason: reason === 'no-source' && leaf?.goal === 'dwarf-readiness' && !permitTraining ? 'training-deferred' : reason,
                    sourceReason: prior?.reason, message: prior?.message,
                };
                const signature = JSON.stringify(detail);
                if (reportedSkips.has(signature)) return;
                reportedSkips.add(signature);
                auditEvent('decision', 'requirement-source-skipped', { ...root, ...detail });
            } : undefined,
        });
    }

    await auditOperation('requirement-resolution', `Satisfy ${root.goal}`, root, () => sdk.getState(), async () => {
        let attempts = 0;
        while (attempts < 60 && !met(goal)) {
            let step = plan();
            if (!step && !permitTraining) {
                permitTraining = true;
                auditEvent('decision', 'requirement-training-fallback', { ...root, reason: 'initial-sources-exhausted' });
                step = plan();
            }
            if (!step) break;

            const { goal: need, source, path } = step;
            const before = remaining(need);
            const stop = () => met(goal) || met(need);
            const attemptKey = sourceKey(need, source.id);
            const parameters = {
                ...root, need: label(need), source: source.id, path: describePath(path), attempt: ++attempts,
                remaining: before, timeoutMs: source.timeout ?? 120_000,
            };
            await auditOperation('requirement-source-outcome', `Use ${source.id} to satisfy ${label(need)}`, parameters,
                () => sdk.getState(), async () => {
                    auditEvent('decision', 'requirement-source', parameters);
                    let failure: SourceFailure | undefined;
                    try {
                        const timedOut = await withExecutionDeadline(parameters.timeoutMs,
                            async () => { await source.work(stop); return false; }, () => true);
                        if (timedOut) failure = { reason: 'source-timeout', message: 'Source timed out' };
                    } catch (error) {
                        if (error instanceof TaskUpdateAccepted) throw error;
                        state();
                        failure = {
                            reason: error instanceof SupplySourceError ? error.reason : 'source-error',
                            message: error instanceof Error ? error.message : String(error),
                        };
                    }
                    const after = remaining(need);
                    const goalRemaining = remaining(goal);
                    const consumed = source.id === 'smelt' && after === before && (!count(copper) || !count(tin));
                    const retry = consumed && !retryMaterials;
                    if (retry) retryMaterials = true;
                    const progress = after < before || goalRemaining === 0;
                    if (!progress) {
                        if (consumed) failure = { reason: 'materials-consumed', message: failure?.message ?? 'Smelting consumed ore without producing the bar.' };
                        failure ??= source.id === 'bank'
                            ? { reason: 'bank-shortage', message: 'Bank visit did not reduce the shortage.' }
                            : { reason: 'no-progress', message: 'No required change observed' };
                        if (!retry) failed.set(attemptKey, failure);
                    }
                    const outcome = goalRemaining === 0 || after === 0 ? 'satisfied' : progress ? 'partial' : retry ? 'retry' : 'blocked';
                    const reason = goalRemaining === 0 ? 'goal-satisfied' : after === 0 ? 'requirement-satisfied'
                        : progress ? 'partial-progress' : failure?.reason;
                    const result = { ...parameters, before, remaining: after, goalRemaining, outcome, reason,
                        message: progress ? undefined : failure?.message };
                    if (!progress) auditEvent('setback', 'requirement-source-outcome', result);
                    return result;
                }, result => result);
            if (!met(goal)) await options.checkpoint?.();
        }

        const shortage = remaining(goal);
        if (shortage) {
            const reason = attempts >= 60 ? 'attempt-limit' : 'no-executable-source';
            const sources = [...failed].map(([source, feedback]) => ({ source, ...feedback }));
            const message = `Could not satisfy ${root.goal}. Remaining: ${shortage}. ${sources.map(({ source, message }) => `${source}: ${message}`).join('; ')}`;
            auditEvent('failure', 'requirement-unresolved', { ...root, remaining: shortage, attempts, reason, sources, message });
            throw new Error(message);
        }
        auditEvent('milestone', 'requirement-satisfied', { ...root, attempts });
        return attempts;
    }, attempts => ({ ...root, outcome: 'satisfied', attempts }));
}
