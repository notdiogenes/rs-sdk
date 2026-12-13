import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { executionWait, throwIfExecutionAborted } from '../../sdk/execution-context';
import { nextRequirement, type RequirementSource } from '../requirements';
import { breadMerchants, onKaramja } from './bread-merchants';
import { bakeryCakeBlocker, collectBakeryCakes } from './bread-thieving';
import { cakeSources } from './food-cake';
import { cookingSources } from './food-cooking';
import { directMealSources } from './food-direct';
import { fishingMealSources } from './food-fishing';
import { localMealSources } from './food-merchants';
import { buyFood } from './food-shop';
import { fishTheftSources } from './food-theft';
import { questFood } from './quests/quest-combat';
import { ensureQuestCoins } from './quests/quest-world-supplies';
import { prepareQuestStep, questPhase, travel, type QuestContext, type QuestBankVisit, type QuestStepSupplies } from './quests/shared';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

export const mealItems = [
    { id: 379, name: 'Lobster' }, { id: 1891, name: 'Cake' }, { id: 333, name: 'Trout' },
    { id: 329, name: 'Salmon' }, { id: 361, name: 'Tuna' }, { id: 373, name: 'Swordfish' },
    { id: 385, name: 'Shark' }, { id: 2142, name: 'Cooked meat' }, { id: 2140, name: 'Cooked chicken' },
    { id: 1893, name: '2/3 cake' }, { id: 1895, name: 'Slice of cake' },
] as const;
const mealIds = new Set<number>(mealItems.map(item => item.id));
type Items = readonly { id: number; count: number }[];
const amount = (items: Items, id: number) => items.reduce((sum, item) => sum + (item.id === id ? item.count : 0), 0);

// One edible item is one meal, including a partially eaten cake. Bread is always reserved.
export const mealCount = (items: Items) => items.reduce((sum, item) => sum + (mealIds.has(item.id) ? item.count : 0), 0);

export function mealWithdrawals(inventory: Items, stock: Items, target: number) {
    let missing = Math.max(0, target - mealCount(inventory));
    const plan = [];
    for (const item of mealItems) {
        if (!missing) break;
        const take = Math.min(missing, amount(stock, item.id));
        if (take > 0) plan.push({ ...item, count: amount(inventory, item.id) + take });
        missing -= take;
    }
    return plan;
}

export type FoodSource = RequirementSource<string, () => Promise<void>> & { blocked?: () => string | undefined };
export type FoodOptions = Pick<QuestStepSupplies, 'keep' | 'bank' | 'observeBank' | 'beforeBank'> & {
    unavailable?: ReadonlyMap<string, string>;
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
    coinSpots?: readonly (readonly [number, number])[];
    stock?: () => ReadonlyMap<number, number> | undefined;
    withdrawMeals?: (slots: number, visit: QuestBankVisit) => Promise<void>;
};

// The two Barbarian Village spawns are independent. Never credit a different nearby drop.
async function takeMeat(ctx: QuestContext, x: number, z: number) {
    // A table tile is blocked for walking. Lite can dispatch the pickup from beside it.
    await travel(ctx, x, z, 2);
    const item = (await ctx.sdk.scanGroundItems(5)).find(i => i.id === 2142 && i.x === x && i.z === z);
    if (!item) throw new Error('Cooked meat spawn unavailable at ' + [x, z]);
    const result = await ctx.bot.pickupItem(item);
    auditEvent('check', 'food-ground-pickup', { x, z, itemId: item.id, result, state: auditFrame(ctx.sdk.getState()) });
    if (!result.success) throw new Error(result.message);
}

export async function ensureFood(ctx: QuestContext, target = 3, options: FoodOptions = {}) {
    if (!Number.isSafeInteger(target) || target < 1 || target > 28) throw new Error('Invalid meal target.');
    const { sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const maxAge = 10_000;
    const stateError = 'Food acquisition requires fresh state from the same living player.';
    function livingState(s = sdk.getState()) {
        throwIfExecutionAborted();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.player.lifeId !== life) {
            throw new Error(stateError);
        }
        return s;
    }
    function state() {
        const s = livingState();
        if (sdk.getStateAge() > maxAge) throw new Error(stateError);
        return s;
    }
    const held = () => mealCount(state().inventory);
    const deficit = () => Math.max(0, target - held());
    const count = (id: number) => countItems(state().inventory, id);
    const cakeTarget = () => count(1891) + deficit();
    const keep = new RegExp([options.keep?.source, questFood.source, '^(?:Coins|Bucket of wax)$'].filter(Boolean).join('|'), 'i');
    let stock = options.stock?.();
    function observeBank(items: Items) {
        stock = new Map(items.map(i => [i.id, i.count]));
        options.observeBank?.(items);
    }
    const bank = { bank: options.bank ?? 'nearest', keep, observeBank, beforeBank: options.beforeBank };
    async function withdraw() {
        const selectWithdrawals = (items: Items) => mealWithdrawals(state().inventory, items, target);
        if (options.withdrawMeals) return options.withdrawMeals(deficit(), { selectWithdrawals, observeBank });
        // A non-empty request makes the bank inspect stock even with ample backpack space.
        await prepareQuestStep(ctx, { ...bank, slots: deficit(), selectWithdrawals,
            withdraw: [{ id: 1891, name: 'Cake', count: cakeTarget() }] });
    }
    const merchant = (id: string, npc: RegExp, tile: readonly [number, number], itemId: number,
        eligible?: (ctx: QuestContext) => boolean): FoodSource => ({
        id,
        blocked: () => itemId !== 1891 && !count(995) ? 'No coins for trade'
            : eligible && !eligible(ctx) ? 'Shop access unavailable'
            : id.startsWith('brimhaven-') && !onKaramja(ctx) ? 'Requires access on Karamja' : undefined,
        work: () => buyFood(ctx, { id, npc, tile, itemId }, deficit),
    });
    // These stores also sell food. Reuse their quest, location and combat checks.
    // Keep Chadwell's two stock rows independent when one sells out.
    const alternateStores = breadMerchants.flatMap(({ id, npc, tile, eligible }) => {
        if (id === 'chadwell') return [merchant('west-ardougne-2142', npc, tile, 2142, eligible),
            merchant('west-ardougne-329', npc, tile, 329, eligible)];
        const name = id === 'obli' ? 'shilo' : id === 'sigmund' ? 'rellekka' : id === 'jiminua' ? id : undefined;
        return name ? [merchant(name, npc, tile, 2142, eligible)] : [];
    });
    const sources: FoodSource[] = [
        { id: 'bank', work: withdraw },
        merchant('baker', /^Baker$/i, [2654, 3311], 1891),
        { id: 'bakery-stall', blocked: () => bakeryCakeBlocker(ctx, cakeTarget()),
            work: () => collectBakeryCakes(ctx, cakeTarget()) },
        merchant('aemad', /^Aemad$/i, [2613, 3295], 2142),
        merchant('kortan', /^Kortan$/i, [2613, 3295], 2142),
        { id: 'ground-meat', work: () => takeMeat(ctx, 3077, 3441) },
        { id: 'ground-meat-east', work: () => takeMeat(ctx, 3080, 3443) },
        ...[361, 379, 373].map(id => merchant('brimhaven-' + id, /^Alfonse the waiter$/i, [2793, 3188], id)),
        ...cookingSources(ctx, keep, () => stock),
        ...cakeSources(ctx, keep, () => stock, options.unavailable),
        ...alternateStores,
        ...localMealSources(ctx, deficit),
        ...fishingMealSources(ctx, keep, () => stock, options, observeBank),
        ...fishTheftSources(ctx),
        ...directMealSources(ctx),
    ];
    const failed = new Map<string, string>();
    const skipped = new Set<string>();
    let source = 'inventory', coinsSpent = 0;
    const root = { goal: 'food', target };
    if (deficit() && state().inventory.length + deficit() > 28) {
        await prepareQuestStep(ctx, { ...bank, slots: deficit() });
    }
    while (deficit()) {
        const before = held(), requested = deficit();
        const step = nextRequirement<string, FoodSource>('food', {
            key: String, met: () => !deficit(), sources: () => sources,
            unavailable: (goal, candidate) => {
                const reason = options.unavailable?.get(candidate.id) ?? failed.get(candidate.id) ?? candidate.blocked?.();
                if (reason === undefined) return false;
                const signature = candidate.id + ':' + reason;
                if (!skipped.has(signature)) {
                    skipped.add(signature);
                    auditEvent('decision', 'requirement-source-skipped', { ...root, source: candidate.id, reason,
                        path: [{ goal, source: candidate.id }], before, requested, state: auditFrame(state()) });
                }
                return true;
            },
        });
        if (!step) {
            if (!failed.size) throw new Error('No eligible meal source. ' + [...skipped].join(', '));
            questPhase('food-waiting', { ...root, requested, failures: Object.fromEntries(failed) }, 'Waiting for meal supplies');
            await sdk.waitForTicks(10);
            failed.clear();
            skipped.clear();
            continue;
        }
        source = step.source.id;
        const parameters = { ...root, source, before, requested, path: step.path, state: auditFrame(state()) };
        questPhase('food-acquisition', parameters, 'Obtaining food from ' + source);
        auditEvent('decision', 'requirement-source', parameters);
        if (source !== 'bank') await options.beforeTravel?.();
        if (!deficit()) break;
        let balance = count(995);
        let funding = false;
        let reason: string | undefined;
        try {
            if (source === 'baker' && balance < 55 * deficit()) {
                funding = true;
                await ensureQuestCoins(ctx, 55 * deficit(), { ...bank, slots: deficit() + Number(!balance) },
                    options.coinSpots, { reserveBread: true });
                // Funding the visit must not offset what the Baker actually charges.
                balance = count(995);
                funding = false;
            }
            await step.source.work();
        } catch (error) {
            if (error instanceof TaskUpdateAccepted) throw error;
            const { tick: fromTick } = livingState();
            if (sdk.getStateAge() > maxAge) {
                auditEvent('setback', 'food-observation-gap', { fromTick, lifeId: life, source, funding });
                const tick = await executionWait<number>((resolve, reject) => sdk.onStateUpdate(next => {
                    try {
                        livingState(next);
                        if (next.tick > fromTick && sdk.getStateAge() <= maxAge) resolve(next.tick);
                    } catch (error) {
                        reject(error);
                    }
                }));
                state();
                auditEvent('check', 'food-observation-resumed', { fromTick, tick, lifeId: life, source, funding });
                // Recount any coins credited during the gap before deciding whether to fund again.
                if (funding) continue;
            }
            reason = String(error);
        }
        await sdk.waitForTicks(1);
        const after = held(), acquired = after - before, remaining = deficit();
        coinsSpent += Math.max(0, balance - count(995));
        if (remaining && (acquired <= 0 || reason || source === 'bank' || source.startsWith('ground-meat'))) {
            reason ??= acquired <= 0 ? 'No meals received' : 'Available meals exhausted';
            failed.set(source, reason);
        }
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...parameters, after, acquired, remaining, reason, outcome: !remaining ? 'complete' : acquired > 0 ? 'partial' : 'failed',
            resultState: auditFrame(state()), coinsSpent,
        });
        if (remaining) await options.checkpoint?.();
    }
    auditEvent('milestone', 'requirement-satisfied', { ...root, source, carried: held(), state: auditFrame(state()) });
    return { source, coinsSpent };
}
