import { auditEvent } from '../../sdk/audit-trace';
import { itemCount, resolveItemRequirements, type ItemAcquisition, type ItemRequirement } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState } from '../../sdk/types';
import { nextActivityRequirement } from '../activity-requirements';
import type { Tile } from '../bank-locations';
import { advanceBankedRequirement, resumeQuestRequirement } from './resolve-activity';
import { carriedMiningPickaxe, ensureSmithingMould, gatherOreDeficits, type SupplyReport } from './supply-requirements';
import type { TaskCheckpoint } from './update-checkpoint';

type Options = {
    returnTo?: Tile;
    checkpoint?: TaskCheckpoint;
    report?: SupplyReport;
    reserveIron?: number;
};

type Acquire = (ctx: ScriptContext, plan: ItemAcquisition, state: BotWorldState,
    report: SupplyReport, checkpoint?: TaskCheckpoint) => Promise<boolean>;

const providers: Record<ItemAcquisition['provider'], Acquire> = {
    mine(ctx, plan, state, report, checkpoint) {
        if (plan.provider !== 'mine') throw new Error('Expected ore requirements.');
        const ores = plan.deficits.map(({ itemId, ore, carried, missing }) => ({
            id: itemId, ore, target: carried + missing,
        }));
        return gatherOreDeficits(ctx, ores, state.bank.items, report, checkpoint);
    },
    'ammo-mould': (ctx, _, __, report, checkpoint) =>
        ensureSmithingMould(ctx, report, checkpoint, () => resumeQuestRequirement(ctx, 'dwarf-cannon')),
};

function observe(ctx: ScriptContext, life?: number) {
    const state = ctx.sdk.getState();
    if (!state?.inGame || !state.player || state.player.isDead || ctx.sdk.getStateAge() > 10_000 ||
        (life !== undefined && state.player.lifeId !== life)) {
        throw new Error('Item acquisition requires fresh state from the same living player.');
    }
    return { state, life: state.player.lifeId };
}

/** Run one action. A gain, partial load or journal advance is a reason to
 * inspect stock again, never proof that the parent order has been delivered. */
export async function advanceItemRequirements(ctx: ScriptContext, goals: readonly ItemRequirement[],
    { returnTo, report = () => {}, checkpoint, reserveIron }: Options = {}) {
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
    if (nextActivityRequirement(plan.prerequisites, state)) {
        if (!returnTo) return 'blocked';
        if (await advanceBankedRequirement(ctx, plan.prerequisites, returnTo, checkpoint, reserveIron)) return 'recheck';
    }
    const status = state.questJournal?.[7356];
    auditEvent('decision', 'item-acquisition', { goals, plan });
    const acted = await providers[plan.provider](ctx, plan, state, report, checkpoint);
    const after = observe(ctx, life).state;
    const gained = plan.deficits.some(d => itemCount(after.inventory, d.itemId) > d.carried);
    const resumed = plan.provider === 'ammo-mould' && status === 'in-progress' && after.questJournal?.[7356] === 'complete';
    if (gained || resumed) return 'recheck';
    if (!acted) return 'blocked';
    if (plan.provider === 'mine' && (after.inventory.length >= 28 ||
        (carriedMiningPickaxe(state) && !carriedMiningPickaxe(after)))) return 'recheck';
    throw new Error(`No item gain from ${plan.provider} for ${plan.deficits.map(d => d.itemId).join(', ')}.`);
}
