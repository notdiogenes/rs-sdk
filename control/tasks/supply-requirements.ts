import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted, withExecutionDeadline } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { nextRequirement, type RequirementSource } from '../requirements';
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

const names: Record<number, string> = {
    [coins]: 'Coins', [bronze]: 'Bronze bar', [copper]: 'Copper ore', [tin]: 'Tin ore',
    ...Object.fromEntries(miningPickaxes.map(pick => [pick.id, pick.name])),
};
const item = (id: number, count = 1): Supply => ({ item: id, count });
const key = (goal: Supply) => typeof goal === 'string' ? goal : String(goal.item);
const label = (goal: Supply) => typeof goal === 'string' ? goal : `${goal.count} × ${names[goal.item]}`;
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

export function ensureBronzeBar(ctx: ScriptContext, options?: Options) {
    return ensureSupply(ctx, item(bronze), options);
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
    const failed = new Map<string, string>();
    const temporarilyUnavailable = new Set<number>();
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
            if (!stock) {
                temporarilyUnavailable.add(id);
                throw new Error(`${names[id]} is out of stock.`);
            }
            const price = Math.max(1, stock.buyPrice || stock.baseCost * 3);
            if (count(coins) < price + reserve) throw new Error(`Need ${price + reserve} coins to buy ${names[id]}.`);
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
            return [...banked, ground, ...temporarilyUnavailable.has(bronzePickaxe) ? [] : [purchase],
                dwarfDrop(bronzePickaxe, 1)];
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
                const purchase: Source = {
                    id: 'shantay', requires: [item(coins, 16 + reserve)],
                    work: () => buy(bronze, 3304, 3124, /^Shantay$/i, reserve),
                };
                const smelt: Source = { id: 'smelt', requires: [item(copper), item(tin)], work: async stop => {
                    await options.beforeTravel?.();
                    const { worldX, worldZ } = state().player;
                    const distance = ([x, z]: readonly [number, number]) => Math.max(Math.abs(x - worldX), Math.abs(z - worldZ));
                    let feedback = 'No furnace available';
                    for (const [x, z] of [...furnaces].sort((a, b) => distance(a) - distance(b))) {
                        if (stop() || !count(copper) || !count(tin)) return;
                        try {
                            await travel(ctx, x, z, 2);
                            const furnace = (await sdk.scanNearbyLocs(8)).find(loc => loc.id === 2781 && loc.x === x && loc.z === z);
                            const ore = state().inventory.find(entry => entry.id === copper);
                            if (!furnace || !ore) continue;
                            const action = await bot.useItemOnLoc(ore, furnace);
                            feedback = action.message;
                            if (stop()) return;
                            await sdk.waitForCondition(() => stop(), 8_000, { expectedTimeout: true });
                            return;
                        } catch (error) {
                            state();
                            feedback = error instanceof Error ? error.message : String(error);
                        }
                    }
                    throw new Error(feedback);
                } };
                const buyBar = temporarilyUnavailable.has(bronze) ? [] : [purchase];
                return [...banked, ...(met(item(copper)) && met(item(tin)) ? [smelt, ...buyBar] :
                    count(coins) >= 16 + reserve ? [...buyBar, smelt] : [smelt, ...buyBar]), dwarfDrop(bronze, target)];
            }
            default:
                return banked;
        }
    }

    let retryMaterials = false;
    for (let attempt = 0; attempt < 60 && !met(goal); attempt++) {
        const plan = () => nextRequirement<Supply, Work>(goal, {
            key, met, sources: need => sources(need).filter(source => !failed.has(`${key(need)}:${source.id}`)),
        });
        let step = plan();
        if (!step && !permitTraining) {
            permitTraining = true;
            step = plan();
        }
        if (!step) break;
        const { goal: need, source } = step;
        const before = remaining(need);
        const stop = () => met(goal) || met(need);
        const attemptKey = `${key(need)}:${source.id}`;
        let feedback = 'No required change observed';
        auditEvent('decision', 'requirement-source', { goal: label(goal), need: label(need), source: source.id, remaining: before });
        try {
            const timedOut = await withExecutionDeadline((source as Source).timeout ?? 120_000,
                async () => { await source.work(stop); return false; }, () => true);
            if (timedOut) feedback = 'Source timed out';
        } catch (error) {
            if (error instanceof TaskUpdateAccepted) throw error;
            state();
            feedback = error instanceof Error ? error.message : String(error);
        }
        const after = remaining(need);
        // A failed smelt may consume ore. Replan the missing ingredients once.
        const consumed = source.id === 'smelt' && !retryMaterials && after === before && (!count(copper) || !count(tin));
        if (consumed) retryMaterials = true;
        if (after >= before && !met(goal) && !consumed) failed.set(attemptKey, feedback);
        auditEvent(after < before || met(goal) ? 'result' : 'setback', 'requirement-source-outcome', {
            goal: label(goal), need: label(need), source: source.id, before, remaining: after, message: after < before ? undefined : feedback,
        });
        if (!met(goal)) await options.checkpoint?.();
    }
    if (!met(goal)) throw new Error(`Could not satisfy ${label(goal)}. Remaining: ${remaining(goal)}. ${[...failed].map(([source, error]) => `${source}: ${error}`).join('; ')}`);
    auditEvent('milestone', 'requirement-satisfied', { goal: label(goal) });
}
