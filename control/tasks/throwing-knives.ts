import { planBronzeLoad, bronzeOres } from '../../sdk/bronze';
import { carriedMiningPickaxe } from '../../sdk/mining-tools';
import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { nextRequirement, type RequirementSource } from '../requirements';
import { createSupplyResolver } from './supply-requirements';
import { resolveItemSupply } from './supply-sources';
import { buyShopSupply, ShopSupplyError } from './shop-supply';
import { questSkill } from './quests/quest-combat';
import { ensureQuestCoins } from './quests/quest-coins';
import { continueDialog, fitQuestBankSpace, makeQuestBankSpace, openNearestQuestBank, prepareQuestStep, questPhase, travel,
    type QuestContext, type QuestStepSupplies } from './quests/shared';
import type { TaskCheckpoint } from './update-checkpoint';

export const throwingKnifeIds: readonly number[] = [863, 871, 864, 870];
export const throwingKnifeKeep = /^(?:bronze|iron) (?:knife|knives)(?:\(p\))?$/i;
export const throwingKnifeRecipes = [
    { id: 863, name: 'Iron knife', product: 'iron throwing knives', bar: 2351, smithing: 22 },
    { id: 864, name: 'Bronze knife', product: 'bronze throwing knives', bar: 2349, smithing: 7 },
] as const;

const westVarrockBank = [3185, 3436] as const;
const westVarrockAnvil = [3188, 3423] as const;
const varrockGeneral = [3218, 3415] as const;
const hammer = 2347;
const bronzeBar = 2349;
const ironBar = 2351;
const hammerPriceLimit = 15;
const keepSmithing = /^(?:hammer|(?:copper|tin) ore|(?:bronze|iron) bar|(?:bronze|iron|steel|mithril|adamant|rune) pickaxe)$/i;

type KnifeRequirement = 'knives' | 'smithing-7' | 'hammer' | 'bronze-bars' | 'iron-bars';
type KnifeSource = RequirementSource<KnifeRequirement, () => Promise<void>>;

export type ThrowingKnifeOptions = {
    ids?: readonly number[];
    keep?: RegExp;
    bankIfNeeded?: QuestStepSupplies['bankIfNeeded'];
    banked?: boolean;
    phase?: (label: string) => void;
    checkpoint?: TaskCheckpoint;
};

const count = (ctx: QuestContext, id: number) => countItems(ctx.sdk.getInventory(), id);
const liveGuard = (ctx: QuestContext) => {
    const life = ctx.sdk.getState()?.player?.lifeId;
    return () => {
        throwIfExecutionAborted();
        const state = ctx.sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life ||
            ctx.sdk.getStateAge() > 10_000) throw new Error('Throwing knife supply requires fresh state from the same living player.');
        return state;
    };
};

export function throwingKnivesHeld(ctx: QuestContext, ids: readonly number[] = throwingKnifeIds) {
    return [...ctx.sdk.getInventory(), ...ctx.sdk.getEquipment()]
        .filter(item => ids.includes(item.id))
        .reduce((total, item) => total + item.count, 0);
}

/** Withdraw only the deficit and leave the caller’s bank session open. */
export async function withdrawOpenBankThrowingKnives(ctx: QuestContext, target: number, {
    ids = throwingKnifeIds, reserve = 0,
}: { ids?: readonly number[]; reserve?: number } = {}) {
    const { bot, sdk } = ctx;
    const state = liveGuard(ctx);
    const held = () => throwingKnivesHeld(ctx, ids);
    const before = held();
    for (const id of sdk.getBankItems().filter(item => ids.includes(item.id) && item.count > 0).map(item => item.id)) {
        state();
        if (held() >= target) break;
        const stock = sdk.getBankItems().find(item => item.id === id);
        if (!stock || (!count(ctx, id) && sdk.getInventory().length >= 28 - reserve)) continue;
        const amount = Math.min(stock.count, target - held());
        const previous = count(ctx, id);
        const result = await bot.withdrawItem(stock, amount, { asNote: false });
        state();
        auditEvent('check', 'throwing-knives-bank-withdrawal', { id, before: previous, after: count(ctx, id), amount, result });
    }
    return { acquired: held() - before, hasMore: sdk.getBankItems().some(item => ids.includes(item.id) && item.count > 0) };
}

export async function withdrawThrowingKnives(ctx: QuestContext, target: number, options: ThrowingKnifeOptions = {}) {
    const ids = options.ids ?? throwingKnifeIds;
    if (throwingKnivesHeld(ctx, ids) >= target) return { acquired: 0, hasMore: false };
    const state = liveGuard(ctx);
    await openNearestQuestBank(ctx);
    try {
        state();
        if (ctx.sdk.getBankItems().some(item => ids.includes(item.id) && item.count > 0 && !count(ctx, item.id))) {
            const keep = new RegExp([options.keep?.source, throwingKnifeKeep.source].filter(Boolean).join('|'), 'i');
            await makeQuestBankSpace(ctx, 1, keep, undefined, options.bankIfNeeded);
        }
        return await withdrawOpenBankThrowingKnives(ctx, target, { ids });
    } finally {
        if (ctx.sdk.isBankOpen()) {
            const result = await ctx.bot.closeBank();
            if (ctx.sdk.isBankOpen()) throw new Error('Could not close the throwing knife bank: ' + result.message);
        }
    }
}

async function buyHammer(ctx: QuestContext, bank: QuestStepSupplies) {
    await ensureQuestCoins(ctx, hammerPriceLimit, bank, [], { revisitSources: true });
    for (let poll = 0; poll < 8 && !count(ctx, hammer); poll++) {
        try {
            await buyShopSupply(ctx, { id: 'varrock-hammer', npc: /^shop ?keeper$/i, tile: varrockGeneral, itemId: hammer },
                () => Number(!count(ctx, hammer)), { maxUnitPrice: hammerPriceLimit });
        } catch (error) {
            if (!(error instanceof ShopSupplyError) || error.reason !== 'zero-stock' || poll === 7) throw error;
            await ctx.sdk.waitForTicks(20);
        }
    }
}

export async function smithThrowingKnives(ctx: QuestContext, target: number, options: ThrowingKnifeOptions = {}) {
    const ids = options.ids ?? throwingKnifeIds;
    if (!Number.isSafeInteger(target) || target < 1) throw new Error('Expected a positive throwing knife count.');
    if (!throwingKnifeRecipes.some(recipe => ids.includes(recipe.id))) throw new Error('No permitted throwing knife recipe.');
    const state = liveGuard(ctx);
    const held = () => {
        state();
        return throwingKnivesHeld(ctx, ids);
    };
    const remaining = () => Math.max(0, target - held());
    if (!remaining()) return;

    const keep = new RegExp([options.keep?.source, keepSmithing.source, throwingKnifeKeep.source].filter(Boolean).join('|'), 'i');
    const bank: QuestStepSupplies = { bank: westVarrockBank, keep, bankIfNeeded: options.bankIfNeeded };
    const { ensureBronzeBar, observeBank } = createSupplyResolver(ctx, {
        checkpoint: options.checkpoint,
        withdraw: (supplies, slots, withdrawAny, visit) => prepareQuestStep(ctx, {
            ...bank, slots, withdraw: supplies, withdrawAny, ...visit,
        }),
    });
    await prepareQuestStep(ctx, { ...bank, slots: 0, observeBank, withdraw: [
        { id: hammer, name: 'Hammer', count: 1 },
    ] });
    const barBatch = () => Math.min(8, Math.ceil(remaining() / 5));
    let ironBankExhausted = false;
    const met = (goal: KnifeRequirement) => {
        switch (goal) {
            case 'knives': return remaining() === 0;
            case 'smithing-7': return questSkill(ctx, 'Smithing') >= 7;
            case 'hammer': return count(ctx, hammer) > 0;
            case 'bronze-bars': return count(ctx, bronzeBar) > 0;
            case 'iron-bars': return count(ctx, ironBar) > 0;
        }
    };

    async function smith(product: string, bar: number, produced: number, done: () => boolean) {
        await travel(ctx, ...westVarrockAnvil, 0);
        let missed = 0;
        while (!done() && count(ctx, bar) > 0) {
            state();
            await options.checkpoint?.();
            if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
            const before = count(ctx, produced);
            const action = await ctx.bot.smithAtAnvil(product);
            // The anvil publishes its product before the script’s three-tick delay finishes.
            await ctx.sdk.waitForTicks(3);
            state();
            const after = count(ctx, produced);
            auditEvent('check', 'throwing-knives-smithing', { product, before, after, smithing: questSkill(ctx, 'Smithing'), action });
            if (after > before) missed = 0;
            else if (++missed >= 3) throw new Error(`Could not smith ${product}: ${action.message}`);
        }
        if (ctx.sdk.getDialog()?.isOpen) await continueDialog(ctx);
    }

    function sources(goal: KnifeRequirement): KnifeSource[] {
        switch (goal) {
            case 'knives':
                return [
                    ...(ids.includes(863) && questSkill(ctx, 'Smithing') >= 22 && (!ironBankExhausted || count(ctx, ironBar)) ? [{
                        id: 'smith-iron-knives', requires: ['hammer', 'iron-bars'] as const,
                        work: () => smith('iron throwing knives', ironBar, 863, () => !remaining()),
                    }] : []),
                    ...(ids.includes(864) ? [{ id: 'smith-bronze-knives', requires: ['hammer', 'smithing-7', 'bronze-bars'] as const,
                        work: () => smith('bronze throwing knives', bronzeBar, 864, () => !remaining()) }] : []),
                ];
            case 'smithing-7':
                return [{ id: 'smith-bronze-daggers', requires: ['hammer', 'bronze-bars'],
                    work: () => smith('bronze dagger', bronzeBar, 1205, () => met('smithing-7')) }];
            case 'hammer':
                return [{ id: 'buy-hammer', work: () => buyHammer(ctx, bank) }];
            case 'bronze-bars':
                return [{ id: 'source-bronze-bars', work: async () => {
                    const desired = barBatch();
                    // Observe banked bars first. An ore-pair load is only needed
                    // for the deficit, and the pickaxe itself may need a slot.
                    await openNearestQuestBank(ctx);
                    let batch: number;
                    try {
                        const banked = (id: number) => ctx.sdk.getBankItems().find(row => row.id === id)?.count ?? 0;
                        const carried = (id: number) => count(ctx, id);
                        const bars = Math.min(desired, banked(bronzeBar));
                        // A usable stock of bars needs only one slot each.
                        // Smith those before acquiring an ore-pair batch.
                        const pairs = bars ? 0 : desired;
                        const needsTool = !carriedMiningPickaxe(state()) &&
                            bronzeOres.some(id => carried(id) + banked(id) < pairs);
                        const slots = bars + bronzeOres.reduce((n, id) => n + Math.max(0, pairs - carried(id)), 0) + Number(needsTool);
                        const available = await fitQuestBankSpace(ctx, slots, keep, undefined, options.bankIfNeeded);
                        const load = planBronzeLoad(desired, 'stock', carried, banked, available, needsTool);
                        batch = load.bars || load.pairs;
                        auditEvent('decision', 'throwing-knives-bronze-load', { desired, batch, available, ...load,
                            title: 'Plan bronze supplies', explanation: { quantity: `${batch} bars per load; ${available} free inventory slots.` } });
                        if (!batch) throw new Error('No space for a bronze bar or ore pair after protecting the required loadout.');
                        // Transfer stock in the same bank session. The shared
                        // resolver handles only the remaining acquisition.
                        const withdraw = async (id: number, amount: number) => {
                            while (amount > 0) {
                                state();
                                const row = ctx.sdk.getBankItems().find(entry => entry.id === id);
                                if (!row) break;
                                const before = carried(id);
                                const result = await ctx.bot.withdrawItem(row, amount, { asNote: false });
                                state();
                                const gained = carried(id) - before;
                                if (gained <= 0 || gained > amount) throw new Error('Bronze supply transfer was not confirmed: ' + result.message);
                                amount -= gained;
                            }
                        };
                        if (load.bars) await withdraw(bronzeBar, load.bars);
                        else for (const ore of load.ores) if (ore.withdraw) await withdraw(ore.itemId, ore.withdraw);
                        observeBank(ctx.sdk.getBankItems());
                    } finally {
                        if (ctx.sdk.isBankOpen()) await ctx.bot.closeBank();
                    }
                    await ensureBronzeBar(batch);
                } }];
            case 'iron-bars':
                return [{ id: 'withdraw-iron-bars', work: async () => {
                    const desired = barBatch();
                    await openNearestQuestBank(ctx);
                    try {
                        const banked = ctx.sdk.getBankItems().find(row => row.id === ironBar)?.count ?? 0;
                        const batch = Math.min(desired, banked);
                        const available = await fitQuestBankSpace(ctx, batch, keep, undefined, options.bankIfNeeded);
                        const amount = Math.min(batch, available);
                        if (amount > 0) {
                            const row = ctx.sdk.getBankItems().find(row => row.id === ironBar)!;
                            const before = count(ctx, ironBar);
                            const result = await ctx.bot.withdrawItem(row, amount, { asNote: false });
                            if (count(ctx, ironBar) <= before) throw new Error(result.message);
                        }
                        ironBankExhausted = banked === 0;
                        if (!amount && banked > 0) throw new Error('No capacity for an iron bar after protecting the required loadout.');
                        observeBank(ctx.sdk.getBankItems());
                    } finally {
                        if (ctx.sdk.isBankOpen()) await ctx.bot.closeBank();
                    }
                } }];
        }
    }

    const progress = () => [remaining(), questSkill(ctx, 'Smithing'), count(ctx, bronzeBar),
        count(ctx, ironBar), count(ctx, hammer), ironBankExhausted].join(':');
    while (remaining()) {
        state();
        await options.checkpoint?.();
        const step = nextRequirement<KnifeRequirement, KnifeSource>('knives', { key: goal => goal, met, sources });
        if (!step) throw new Error(`No source for the remaining ${remaining()} throwing knives.`);
        const before = progress();
        const label = `Prepare throwing knives (${target - remaining()}/${target})`;
        if (options.phase) options.phase(label);
        else questPhase('throwing-knives', label);
        auditEvent('decision', 'throwing-knives-source', { path: step.path, remaining: remaining() });
        await step.source.work();
        if (before === progress()) throw new Error(`No progress preparing throwing knives at ${step.source.id}.`);
    }
    auditEvent('milestone', 'throwing-knives-ready', { knives: held() });
}

export async function ensureThrowingKnives(ctx: QuestContext, target: number, options: ThrowingKnifeOptions = {}) {
    const ids = options.ids ?? throwingKnifeIds;
    const result = await resolveItemSupply(ctx, {
        name: 'throwing knives', target, count: () => throwingKnivesHeld(ctx, ids), checkpoint: options.checkpoint,
        sources: [
            { id: 'bank-knives', unavailable: () => options.banked === false ? 'Bank already checked' : undefined,
                acquire: () => withdrawThrowingKnives(ctx, target, options) },
            { id: 'smith-knives', acquire: () => smithThrowingKnives(ctx, target, options) },
        ],
    });
    if (result.shortage) throw new Error(`Missing ${result.shortage} throwing knives.`);
}
