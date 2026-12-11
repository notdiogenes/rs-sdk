import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { miningResources } from '../mining-routes';
import { nextRequirement, type RequirementSource } from '../requirements';
import { gatherOre } from './gather-ore';
import { questFood } from './quests/quest-combat';
import { ensureQuestCoins } from './quests/quest-world-supplies';
import { groundItem, itemNamed, prepareQuestStep, travel, type QuestBankVisit, type QuestContext, type QuestStepSupplies } from './quests/shared';
import { carriedMiningPickaxe, createSupplyResolver } from './supply-requirements';
import { buyTool } from './tool-shop';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

const hammer = 2347, coal = 453;
const recipes = [
    { id: 1420, name: 'Iron mace', level: 17, bar: 2351, barName: 'Iron bar', ore: 'iron', coal: 0 },
    { id: 1424, name: 'Steel mace', level: 32, bar: 2353, barName: 'Steel bar', ore: 'iron', coal: 2 },
    { id: 1430, name: 'Adamant mace', level: 72, bar: 2361, barName: 'Adamantite bar', ore: 'adamantite', coal: 6 },
] as const;
const furnaces = [
    { id: 'smelt-falador', x: 2975, z: 3368 }, { id: 'smelt-lumbridge', x: 3226, z: 3255 },
    { id: 'smelt-kharid', x: 3272, z: 3185 },
] as const;
type Goal = number | 'pickaxe';
type Source = RequirementSource<Goal, () => Promise<void>> & { blocked?: () => string | undefined };
export type SmithMaceOptions = Pick<QuestStepSupplies, 'bank' | 'beforeBank' | 'observeBank' | 'keep'> & {
    stock?: () => ReadonlyMap<number, number> | undefined;
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
    unavailable?: ReadonlyMap<string, string>;
};

function level({ sdk }: QuestContext, skill: string) {
    const current = sdk.getSkill(skill);
    return current?.level ?? current?.baseLevel ?? 0;
}

export function canSmithMace(ctx: QuestContext, id: number) {
    return recipes.some(recipe => recipe.id === id && level(ctx, 'Smithing') >= recipe.level);
}

export function smithMaceBar(id: number): number {
    const recipe = recipes.find(item => item.id === id);
    if (!recipe) throw new Error('Unknown mace ID ' + id);
    return recipe.bar;
}

/** Resolve a single inventory slot. The gear resolver handles eligibility to wear it and other variants. */
export async function ensureSmithMace(ctx: QuestContext, id: number, options: SmithMaceOptions = {}) {
    const { bot, sdk } = ctx;
    const recipe = recipes.find(item => item.id === id);
    if (!recipe) throw new Error('Unknown mace ID ' + id);
    const { bar, barName, ore, name } = recipe;
    const oreId = miningResources[ore].items[0];
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Smithing requires fresh state from the same living player.');
        }
        return s;
    }
    const count = (goal: Goal) => goal === 'pickaxe' ? Number(!!carriedMiningPickaxe(state())) : countItems(state().inventory, goal);
    const items = () => state().inventory.map(({ id, count }) => ({ id, count }));
    const target = (goal: Goal) => goal === coal ? recipe.coal : 1;
    const missing = (goal: Goal) => Math.max(0, target(goal) - count(goal));
    const met = (goal: Goal) => !missing(goal);
    if (met(id)) return;
    if (!canSmithMace(ctx, id)) throw new Error(name + ' requires Smithing ' + recipe.level);

    const keep = new RegExp([options.keep?.source, questFood.source,
        '^(?:Coins|Bucket of wax|Hammer|.* pickaxe|Coal|' + barName + '|' + miningResources[ore].label + ' ore)$',
    ].filter(Boolean).join('|'), 'i');
    let stock = options.stock?.();
    const observeBank: NonNullable<QuestBankVisit['observeBank']> = items => {
        stock = new Map(items.map(item => [item.id, item.count]));
        options.observeBank?.(items);
    };
    const bank = { bank: options.bank ?? 'nearest', beforeBank: options.beforeBank, keep, observeBank };
    const pickaxes = createSupplyResolver(ctx, {
        beforeTravel: options.beforeTravel, checkpoint: options.checkpoint,
        withdraw: (withdraw, slots, withdrawAny, visit) => prepareQuestStep(ctx, {
            ...bank, slots, withdraw, withdrawAny, ...visit,
            observeBank: items => { observeBank(items); visit?.observeBank?.(items); },
        }),
    });
    const banked = (source: string, item: number, label: string): Source => ({
        id: source, blocked: () => stock && !stock.get(item) ? 'Observed empty bank stock' : undefined,
        work: () => prepareQuestStep(ctx, {
            ...bank, slots: missing(item), withdraw: [{ id: item, name: label, count: target(item) }],
        }),
    });
    const mine = (resource: 'iron' | 'adamantite' | 'coal'): Source => {
        const { level: required, items } = miningResources[resource];
        return {
            id: 'mine-' + resource, requires: ['pickaxe'],
            blocked: () => level(ctx, 'Mining') < required ? 'Requires Mining ' + required : undefined,
            work: () => gatherOre(ctx, resource, target(items[0]), () => met(bar) || met(id), {}),
        };
    };
    async function smelt({ x, z }: typeof furnaces[number]) {
        await travel(ctx, x, z, 2);
        const furnace = (await sdk.scanNearbyLocs(8)).find(loc => loc.id === 2781 && loc.x === x && loc.z === z);
        if (!furnace) throw new Error('Missing furnace at ' + [x, z]);
        const item = state().inventory.find(i => i.id === oreId);
        if (!item || !met(coal) || met(bar)) return;
        const before = count(oreId);
        // The single-ore interaction defaults to steel when two coal are carried.
        if (bar === 2351 && count(coal) >= 2 && level(ctx, 'Smithing') >= 30) {
            const smelt = furnace.optionsWithIndex.find(option => /^smelt$/i.test(option.text));
            if (!smelt) throw new Error('Missing Smelt option.');
            const opened = await sdk.sendInteractLoc(x, z, furnace.id, smelt.opIndex);
            if (!opened.success) throw new Error(opened.message);
            const ironOne = 3991; // smelting:com_19
            await sdk.waitForCondition(s => s.dialog.isOpen && (s.dialog.options.some(o => o.componentId === ironOne) ||
                !!s.dialog.allComponents?.some(c => c.id === ironOne)), 8_000, { expectedTimeout: true });
            state();
            const sent = await sdk.sendClickComponent(ironOne);
            if (!sent.success) throw new Error(sent.message);
        } else {
            const sent = await sdk.sendUseItemOnLoc(item.slot, x, z, furnace.id);
            if (!sent.success) throw new Error(sent.message);
        }
        await sdk.waitForCondition(() => met(bar) || count(oreId) < before, 9_000, { expectedTimeout: true });
    }

    const sources = new Map<Goal, Source[]>([
        [id, [{ id: 'smith-varrock', requires: [bar, hammer], work: async () => {
            await travel(ctx, 3187, 3424, 1);
            if (!met(hammer) || !met(bar) || met(id)) return;
            const result = await bot.smithAtAnvil(name, { barPattern: itemNamed(barName) });
            if (!met(id)) throw new Error('No ' + name + ' after smithing: ' + result.message);
            // smithing_anvil publishes the product before its three-tick player delay ends.
            await sdk.waitForTicks(3);
            if (!met(id)) throw new Error(name + ' lost before the anvil handoff.');
        } }]],
        [bar, [banked('smith-bar-bank', bar, barName), ...furnaces.map(furnace => ({
            id: furnace.id, requires: [oreId, coal], work: () => smelt(furnace),
        }))]],
        [oreId, [banked('smith-ore-bank', oreId, miningResources[ore].label + ' ore'), mine(ore)]],
        [coal, [banked('smith-coal-bank', coal, 'Coal'), mine('coal')]],
        ['pickaxe', [{ id: 'smith-pickaxe', work: async () => {
            if (stock) pickaxes.observeBank([...stock].map(([id, count]) => ({ id, count })));
            await pickaxes.ensureMiningPickaxe();
        } }]],
        [hammer, [banked('smith-hammer-bank', hammer, 'Hammer'), {
            id: 'hammer-khazard', work: async () => {
                await buyTool(ctx, { id: 'hammer-khazard', tile: [2641, 3171], npc: /^Shop keeper$/i, itemId: hammer },
                    () => missing(hammer), total => ensureQuestCoins(ctx, total, bank, [], { reserveBread: true }));
            },
        }, { id: 'hammer-spawn', work: () => groundItem(ctx, /^Hammer$/i, 2684, 3318) }]],
    ]);
    const failed = new Map(options.unavailable);
    while (!met(id)) {
        await options.checkpoint?.();
        if (!canSmithMace(ctx, id)) throw new Error(name + ' requires Smithing ' + recipe.level);
        const step = nextRequirement<Goal, Source>(id, {
            key: String, met, sources: goal => sources.get(goal) ?? [],
            unavailable: (_, source) => failed.has(source.id) || !!source.blocked?.(),
            onSkip(path, reason) {
                const last = path.at(-1)!;
                const source = sources.get(last.goal)?.find(s => s.id === last.source);
                auditEvent('decision', 'smith-source-skipped', { path, source: last.source, itemId: last.goal,
                    reason: failed.get(last.source ?? '') ?? source?.blocked?.() ?? reason });
            },
        });
        if (!step) throw new Error('No eligible smithing source for ' + name + '. ' + [...failed.values()].join(' '));
        const { goal, source, path } = step;
        await options.beforeTravel?.();
        if (met(id) || met(goal)) continue;
        const before = count(goal), start = auditFrame(state()), inventory = items(), ores = count(oreId);
        let reason;
        try {
            if (goal !== id && goal !== bar && !source.id.endsWith('-bank') && state().inventory.length + missing(goal) > 28) {
                await prepareQuestStep(ctx, { ...bank, slots: missing(goal) });
            }
            await source.work();
        } catch (error) {
            state();
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = String(error);
        }
        const after = count(goal);
        if (!met(goal) && after <= before) {
            // Impure iron consumes ore. Replan from the exact deficit before trying the furnace again.
            if (goal === bar && bar === 2351 && count(oreId) < ores) reason ??= 'Iron ore consumed without a bar';
            else failed.set(source.id, reason ??= 'No observed gain at ' + source.id);
        }
        auditEvent(met(goal) ? 'milestone' : 'setback', 'smith-source', {
            source: source.id, itemId: goal, path, before, after, requested: target(goal) - before,
            acquired: after - before, remaining: missing(goal), reason, state: start, resultState: auditFrame(state()),
            inventory, resultInventory: items(),
        });
    }
}
