import { requireFreshSupply } from './supply-freshness';
import { fishRecipes } from '../../sdk/fish-recipes';
import { auditEvent } from '../../sdk/audit-trace';
import { coins, coinRequirement, itemCount, resolveItemRequirements, shopRunes, type ItemAcquisition, type SupplyGoal } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { nextActivityRequirement } from '../activity-requirements';
import type { Tile } from '../bank-locations';
import { advanceBankedRequirement, resumeQuestRequirement } from './resolve-activity';
import { openNearestQuestBank } from './quests/shared';
import { ensureCoins } from './coin-supply';
import { acquireRopeDeficit } from './rope-supply';
import { acquireOrdinaryDeficit } from './ordinary-supply';
import { mineResources } from './mine-resources';
import { acquireRuneDeficit } from './rune-supply';
// Bind before an activity starts: a deferred import here can wait on the
// active controller through the fishing-tackle/supply/melee module cycle.
import { fishSharks } from './fish-sharks';
import { acquireBronzeDeficit, carriedMiningPickaxe, ensureSmithingMould, gatherOreDeficits, readyMiningTool, type SupplyReport } from './supply-requirements';
import type { PurchaseFunding } from './shop-supply';
import type { TaskCheckpoint } from './update-checkpoint';

type Options = {
    returnTo?: Tile;
    checkpoint?: TaskCheckpoint;
    report?: SupplyReport;
    reserveIron?: number;
    reserveCoins?: number;
    /** Acquisition and nested coin funding must leave the parent's food untouched. */
    protectFood?: boolean;
    /** Only at a checkpoint where the whole pack may be deposited. */
    bankBulk?: boolean;
};

type Acquire = (ctx: ScriptContext, plan: ItemAcquisition, state: BotWorldState,
    report: SupplyReport, checkpoint: TaskCheckpoint | undefined, funding: PurchaseFunding & Pick<Options, 'protectFood'>) => Promise<boolean>;

const providers: Record<ItemAcquisition['provider'], Acquire> = {
    mine(ctx, plan, state, report, checkpoint, funding) {
        if (plan.provider !== 'mine') throw new Error('Expected ore requirements.');
        const ores = plan.deficits.map(({ itemId, ore, carried, missing }) => ({
            id: itemId, ore, target: carried + missing,
        }));
        return gatherOreDeficits(ctx, ores, state.bank.items, report, checkpoint, funding);
    },
    async bronze(ctx, plan, state, report, checkpoint, funding) {
        if (plan.provider !== 'bronze') throw new Error('Expected a bronze requirement.');
        const { carried, missing } = plan.deficits[0];
        const capacity = 28 - state.inventory.length;
        if (capacity < 1) throw new Error('No space to acquire a bronze bar.');
        await acquireBronzeDeficit(ctx, carried + Math.min(missing, capacity, 9), checkpoint, funding, report);
        return true;
    },
    async pickaxe(ctx, _, state, report, checkpoint, funding) {
        await readyMiningTool(ctx, state.bank.items, checkpoint, report, funding);
        return true;
    },
    async coins(ctx, plan, state, _report, _checkpoint, { protectFood }) {
        if (plan.provider !== 'coins') throw new Error('Expected a coin requirement.');
        const { carried, banked, missing } = plan.deficits[0];
        // Banked coins already credited to an ownership goal must stay there.
        // Inventory goals use the transfer step before reaching this handler.
        if (banked) {
            const closed = await ctx.bot.closeBank();
            if (observe(ctx, state.player!.lifeId).state.bank.isOpen) throw new Error(closed.message);
        }
        await ensureCoins(ctx, carried + missing, { bank: 'nearest', keep: /.*/ }, [], {
            protectFood,
            unavailable: banked ? new Map([['bank', 'Already credited to the requested balance']]) : undefined,
        });
        return true;
    },
    async rune(ctx, plan, state, report, checkpoint, funding) {
        if (plan.provider !== 'rune') throw new Error('Expected rune requirements.');
        // Bring the normal basket price if already banked. Only the merchant's
        // live quote can trigger earning coins or drawing a larger balance.
        const normal = plan.deficits.reduce((sum, d) => sum + shopRunes.get(d.itemId)!.cost * d.missing,
            funding.reserveCoins ?? 0);
        const held = itemCount(state.inventory, coins);
        const slots = plan.deficits.filter(d => !d.carried).length + Number(!held);
        if (state.inventory.length + slots > 28) throw new Error('No room for rune stacks and purchase coins.');
        if (held < normal && held + itemCount(state.bank.items, coins) >= normal) await funding.fund(normal);
        for (const { itemId, carried, missing } of plan.deficits) {
            const result = await acquireRuneDeficit(ctx, itemId, carried + missing, funding, checkpoint);
            report(itemId, result.source ?? 'inventory', result.count);
            await checkpoint?.();
        }
        return true;
    },
    async ordinary(ctx, plan, state, report, checkpoint, funding) {
        if (plan.provider !== 'ordinary') throw new Error('Expected ordinary item requirements.');
        const { itemId, carried, missing } = plan.deficits[0];
        const capacity = 28 - state.inventory.length;
        if (capacity < 1) throw new Error('No space to acquire item ' + itemId);
        const result = await acquireOrdinaryDeficit(ctx, itemId, carried + Math.min(capacity, missing), funding, checkpoint);
        report(itemId, result.source ?? 'inventory', result.count);
        return true;
    },
    async essence(ctx, plan, _, report, checkpoint, funding) {
        if (plan.provider !== 'essence') throw new Error('Expected rune essence requirements.');
        const { itemId, carried, banked, missing } = plan.deficits[0];
        const target = carried + banked + missing;
        await mineResources(ctx, 'mine-essence-bank', target, checkpoint, 'Automatic', undefined, funding.reserveCoins);
        await openNearestQuestBank(ctx);
        const after = itemCount(observe(ctx).state.bank.items, itemId);
        if (after < target) throw new Error('Unverified banked rune essence after mining.');
        report(itemId, 'mine-essence-bank', after);
        auditEvent('milestone', 'requirement-satisfied', { itemId, source: 'mine-essence-bank', target, banked: after });
        return true;
    },
    async rope(ctx, plan, state, report, checkpoint, funding) {
        if (plan.provider !== 'rope') throw new Error('Expected a rope requirement.');
        const { itemId, carried, missing } = plan.deficits[0];
        const capacity = 28 - state.inventory.length;
        if (capacity < 1) throw new Error('No space to acquire rope.');
        const result = await acquireRopeDeficit(ctx, carried + Math.min(capacity, missing), funding, checkpoint);
        report(itemId, result.source ?? 'inventory', result.count);
        return true;
    },
    async fish(ctx, plan, _, report, checkpoint, funding) {
        if (plan.provider !== 'fish') throw new Error('Expected a fish requirement.');
        const { itemId, carried, banked, missing } = plan.deficits[0];
        const recipe = Object.values(fishRecipes).find(r => r.raw === itemId || r.cooked === itemId)!;
        const target = carried + banked + missing;
        if (recipe.raw === fishRecipes.trout.raw || recipe.raw === fishRecipes.salmon.raw) {
            const { produceRiverFish } = await import('./river-fishing');
            await produceRiverFish(ctx, recipe.raw === fishRecipes.trout.raw ? 'trout' : 'salmon',
                recipe.cooked === itemId, target, funding, checkpoint);
            report(itemId, 'river-fish', itemCount(observe(ctx).state.bank.items, itemId));
            return true;
        }
        await fishSharks(ctx, recipe.cooked === itemId, checkpoint, 'catherby', target, undefined,
            { product: itemId, preservePack: true, inline: true, reserveCoins: funding.reserveCoins });
        await openNearestQuestBank(ctx);
        report(itemId, 'fish', target);
        return true;
    },
    async 'fishing-tackle'(ctx, plan, _, report, checkpoint, funding) {
        if (plan.provider !== 'fishing-tackle') throw new Error('Expected fishing tackle.');
        const { itemId, carried, missing } = plan.deficits[0];
        const { ensureFishingTackle } = await import('./fishing-tackle');
        await ensureFishingTackle(ctx, itemId, carried + missing, funding, checkpoint);
        report(itemId, 'fishing-tackle', carried + missing);
        return true;
    },
    async 'ammo-mould'(ctx, _, state, report, checkpoint, funding) {
        // Take the usual one-coin price if already available. Only a live
        // stock and price check can authorize earning or a larger withdrawal.
        const goal = coinRequirement(1 + (funding.reserveCoins ?? 0));
        if (state.questJournal?.[7356] === 'complete' && itemCount(state.inventory, coins) +
            itemCount(state.bank.items, coins) >= goal.quantity) {
            await advanceItemRequirements(ctx, [goal]);
        }
        return ensureSmithingMould(ctx, report, checkpoint, () => resumeQuestRequirement(ctx, 'dwarf-cannon'), funding);
    },
};

function observe(ctx: ScriptContext, life?: number) {
    const state = ctx.sdk.getState();
    if (!state?.inGame || !state.player || state.player.isDead ||
        (life !== undefined && state.player.lifeId !== life)) {
        throw new Error('Item acquisition requires fresh state from the same living player.');
    }
    requireFreshSupply(ctx.sdk.getStateAge(), 'Item acquisition requires fresh state from the same living player.');
    return { state, life: state.player.lifeId };
}

/** Run one action. A gain, partial load or journal advance is a reason to
 * inspect stock again, never proof that the parent order has been delivered. */
export async function advanceItemRequirements(ctx: ScriptContext, goals: readonly SupplyGoal[],
    { returnTo, report = () => {}, checkpoint, reserveIron, reserveCoins, bankBulk, protectFood }: Options = {}) {
    if (reserveCoins !== undefined && (!Number.isSafeInteger(reserveCoins) || reserveCoins < 0)) {
        throw new RangeError('Invalid shop coin reserve.');
    }
    const { state, life } = observe(ctx);
    const plan = resolveItemRequirements(goals, state);
    if (plan.step === 'satisfied' || plan.step === 'inspect-bank') return plan.step;
    if (plan.step === 'transfer') {
        const { itemId, quantity, to } = plan;
        const before = itemCount(state.inventory, itemId);
        const banked = itemCount(state.bank.items, itemId);
        const result = to === 'inventory'
            ? await ctx.bot.withdrawItem(state.bank.items.find(i => i.id === itemId)!, quantity, { asNote: false })
            : await ctx.bot.depositItem(state.inventory.find(i => i.id === itemId)!, quantity);
        const delta = to === 'inventory' ? quantity : -quantity;
        const moved = (s: BotWorldState) => s.bank.isOpen && itemCount(s.inventory, itemId) === before + delta &&
            itemCount(s.bank.items, itemId) === banked - delta;
        // The SDK can acknowledge an inventory change before the bank row arrives.
        const after = observe(ctx, life).state;
        if (after.bank.isOpen && !moved(after) && itemCount(after.inventory, itemId) !== before) {
            await ctx.sdk.waitForCondition(s => moved(s) || !s.bank.isOpen || s.player?.lifeId !== life || s.player.isDead);
        }
        if (!moved(observe(ctx, life).state)) {
            throw new Error(`Unverified transfer of item ${itemId} to ${to}: ${result.message}`);
        }
        return 'recheck';
    }
    if (plan.provider === 'essence' && !bankBulk) return 'blocked';
    if (nextActivityRequirement(plan.prerequisites, state)) {
        if (!returnTo) return 'blocked';
        if (await advanceBankedRequirement(ctx, plan.prerequisites, returnTo, checkpoint, reserveIron)) return 'recheck';
    }
    if (bankBulk && plan.provider === 'mine') {
        const bulk = plan.deficits.find(d => d.missing > 27 && d.banked + d.carried + d.missing <= 100_000);
        if (bulk) {
            const target = bulk.banked + bulk.carried + bulk.missing;
            await mineResources(ctx, 'mine-' + bulk.ore + '-bank', target, checkpoint, 'Automatic', undefined, reserveCoins);
            observe(ctx, life);
            report(bulk.itemId, 'mine-bank', target);
            return 'recheck';
        }
    }
    const status = state.questJournal?.[7356];
    auditEvent('decision', 'item-acquisition', { goals, plan });
    const acted = await providers[plan.provider](ctx, plan, state, report, checkpoint, {
        fund: cost => fundPurchase(ctx, cost, protectFood), reserveCoins, protectFood,
    });
    const after = observe(ctx, life).state;
    if (plan.provider === 'pickaxe') {
        if (!carriedMiningPickaxe(after)) throw new Error('No eligible pickaxe after replacement.');
        return 'recheck';
    }
    const gained = plan.deficits.some(d => itemCount(after.inventory, d.itemId) > d.carried ||
        (after.bank.isOpen && itemCount(after.inventory, d.itemId) + itemCount(after.bank.items, d.itemId) > d.carried + d.banked));
    const resumed = plan.provider === 'ammo-mould' && status === 'in-progress' && after.questJournal?.[7356] === 'complete';
    if (gained || resumed) return 'recheck';
    if (!acted) return 'blocked';
    if (plan.provider === 'mine' && (after.inventory.length >= 28 ||
        (carriedMiningPickaxe(state) && !carriedMiningPickaxe(after)))) return 'recheck';
    throw new Error(`No item gain from ${plan.provider} for ${plan.deficits.map(d => d.itemId).join(', ')}.`);
}

/** The shop supplies a verified total balance, including any parent reserve. */
export async function fundPurchase(ctx: ScriptContext, target: number, protectFood?: boolean) {
    if (!Number.isSafeInteger(target) || target < 0) throw new RangeError('Invalid purchase funding target.');
    const goal = coinRequirement(target);
    const { life } = observe(ctx);
    while (itemCount(observe(ctx, life).state.inventory, coins) < target) {
        const result = await advanceItemRequirements(ctx, [goal], { protectFood });
        if (result === 'inspect-bank') await openNearestQuestBank(ctx);
        else if (result !== 'recheck') throw new Error(`Cannot fund a purchase requiring ${target} coins.`);
    }
    if (observe(ctx, life).state.bank.isOpen) {
        const closed = await ctx.bot.closeBank();
        if (observe(ctx, life).state.bank.isOpen) throw new Error(closed.message);
    }
}

/** Use only where the whole bag may be banked for production or a prerequisite. */
export async function ensureAvailableStock(ctx: ScriptContext, itemId: number, quantity: number, checkpoint?: TaskCheckpoint) {
    const goal = { itemId, quantity, location: 'available' as const };
    const { life, state } = observe(ctx);
    const returnTo = { x: state.player!.worldX, z: state.player!.worldZ };
    for (;;) {
        observe(ctx, life);
        const step = await advanceItemRequirements(ctx, [goal], { returnTo, checkpoint, bankBulk: true });
        if (step === 'satisfied') return;
        if (step === 'inspect-bank') await openNearestQuestBank(ctx);
        else if (step !== 'recheck') throw new Error('Unable to source ' + quantity + ' of item ' + itemId);
    }
}
