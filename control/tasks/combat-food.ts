import { executionContext } from '../../sdk/execution-context';
import { itemCount, type SupplyGoal } from '../../sdk/item-requirements';
import type { ScriptContext } from '../../sdk/runner';
import { auditEvent } from '../../sdk/audit-trace';
import { defaultCombatFoodReserve, cookedSharkId } from '../combat-food-policy';
export { defaultCombatFoodReserve, cookedSharkId } from '../combat-food-policy';
import { advanceItemRequirements } from './item-providers';
import { type TaskCheckpoint } from './update-checkpoint';

const reserves = new WeakMap<object, { pending: number }>();
const standalone = {};
function combatFoodReserve() {
    const fleet = executionContext.getStore()?.fleet;
    const owner = fleet ?? standalone;
    let reserve = reserves.get(owner);
    if (!reserve) {
        const value = Number((fleet?.env ?? process.env).RS_ACTIVITY_PENDING_FOOD_RESERVE || 0);
        reserve = { pending: Number.isSafeInteger(value) && value > 0 && value <= 100_000 ? value : 0 };
        reserves.set(owner, reserve);
    }
    return reserve;
}
export const hasPendingCombatFood = () => combatFoodReserve().pending > 0;

/** Call only at a legal mainland bank checkpoint. A recurring combat trip
 * withdraws a small load; production replenishes the absolute reserve only
 * when the existing acceptable food cannot fill that load. */
export async function provisionCombatFood(ctx: ScriptContext, options: {
    missing: number; acceptable: (item: { id: number; name: string }) => boolean;
    reserve?: number; reserveCoins?: number; checkpoint?: TaskCheckpoint;
}) {
    const { sdk, bot } = ctx;
    const reserve = combatFoodReserve();
    const start = sdk.getState();
    if (!start?.bank.isOpen || !start.player || start.player.isDead || start.player.combat?.inCombat)
        throw new Error('Combat food production needs an open, safe bank.');
    const banked = start.bank.items.filter(options.acceptable).reduce((n, row) => n + row.count, 0);
    if (!reserve.pending && banked >= options.missing) return;
    const returnTo = { x: start.player.worldX, z: start.player.worldZ, level: start.player.level };
    // The SDK has a tested Zanaris ladder and staff-gated return route.
    // Other enclosed areas must supply their own legal checkpoint.
    const zanaris = returnTo.x >= 3136 && returnTo.x <= 3263 && returnTo.z >= 9536 && returnTo.z <= 9599 &&
        start.equipment.some(item => /^dramen staff$/i.test(item.name));
    if (returnTo.level !== 0 || (returnTo.z >= 6400 && !zanaris))
        throw new Error('Food production requires a mainland bank checkpoint.');
    const target = Math.max(options.missing, reserve.pending || options.reserve || defaultCombatFoodReserve);
    const goal: SupplyGoal = { itemId: cookedSharkId, quantity: target, location: 'bank' };
    const resuming = reserve.pending > 0;
    reserve.pending = target;
    auditEvent('decision', 'combat-food-reserve-requested', { target, banked:itemCount(start.bank.items,cookedSharkId),
        title:'Replenish combat food', stockLabel:'cooked sharks', returnTitle:'Return to combat bank',
        explanation:{purpose:resuming ? 'Resume the outstanding cooked-shark reserve before continuing combat.' :
            'The bank cannot fill the requested combat trip; replenish the cooked-shark reserve before continuing.',
            quantity: `Requested trip load: ${options.missing}; acceptable food in bank: ${banked}.` } });
    auditEvent('decision', 'requirement-source', { goal: 'combat food reserve', need: 'cooked sharks',
        source: 'fish-and-cook', itemId: cookedSharkId, target, banked, missing: options.missing,
        path: [{ goal: 'combat food reserve', need: 'cooked sharks', source: 'fish-and-cook' }] });
    for (;;) {
        const state = sdk.getState();
        if (!state?.player || state.player.lifeId !== start.player.lifeId || state.player.isDead)
            throw new Error('Combat supply checkpoint changed life.');
        if (state.bank.isOpen && itemCount(state.bank.items, cookedSharkId) >= target) break;
        const result = await advanceItemRequirements(ctx, [goal], { checkpoint: options.checkpoint, reserveCoins: options.reserveCoins });
        if (result === 'satisfied') break;
        if (result !== 'recheck') throw new Error('Could not replenish combat food reserve: ' + result);
    }
    if (sdk.getState()?.bank.isOpen) {
        const closed = await bot.closeBank();
        if (sdk.getState()?.bank.isOpen) throw new Error(closed.message);
    }
    auditEvent('decision','combat-food-reserve-returning',{target, title:'Return to combat bank',
        explanation:{purpose: `Return to the bank that requested ${target.toLocaleString('en-US')} cooked sharks.`}});
    const returned = await bot.travelTo(returnTo, { tolerance: 2 });
    if (!returned.success) throw new Error('Could not return to combat bank: ' + returned.message);
    const opened = await bot.openBank();
    const after = sdk.getState();
    if (!after?.bank.isOpen || after.player?.lifeId !== start.player.lifeId ||
        itemCount(after.bank.items, cookedSharkId) < target) throw new Error('Unverified combat food reserve: ' + opened.message);
    reserve.pending = 0;
    auditEvent('milestone', 'combat-food-reserve-ready', { target, banked: itemCount(after.bank.items, cookedSharkId),
        title:'Return to combat bank', explanation:{outcome: `Verified ${itemCount(after.bank.items,cookedSharkId).toLocaleString('en-US')} cooked sharks at the original bank.`} });
    auditEvent('milestone', 'requirement-satisfied', { goal: 'combat food reserve', itemId: cookedSharkId,
        target, banked: itemCount(after.bank.items, cookedSharkId) });
}
