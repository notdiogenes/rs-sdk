import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { nextRequirement, type RequirementSource } from '../requirements';
import { bakeBread } from './bread-baking';
import { BreadReturnError, breadDrops, canTakeGroundBread, takeGroundBread } from './bread-loot';
import { breadMerchants, canUseKamen, getKamenBread } from './bread-merchants';
import { collectBakeryBread, pickpocketBread, thievingBreadBlocker } from './bread-thieving';
import { buyShopSupply, ShopSupplyError, type PurchaseFunding } from './shop-supply';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';
import { ensureQuestCoins } from './quests/quest-world-supplies';
import { prepareQuestStep, questPhase, type QuestContext, type QuestStepSupplies } from './quests/shared';

const bread = 2309, coins = 995;
type Source = RequirementSource<number, () => Promise<void>> & { blocked?: () => string | undefined };
type Merchant = { id: string; tile: readonly [number, number]; npc: RegExp; open?: (ctx: QuestContext) => Promise<void> };
export type BreadOptions = Pick<QuestStepSupplies, 'keep' | 'bank' | 'observeBank' | 'beforeBank'> & {
    /** A caller can exclude known inaccessible sources, e.g. after a combined bank visit. */
    unavailable?: ReadonlyMap<string, string>;
    /** Edible quest turn-ins that must not be used to fight for drops. */
    reservedMeals?: RegExp;
    /** Respect the parent activity's funding method and protected coin balance. */
    funding?: PurchaseFunding;
    /** Total spend for this order, including any partial purchases. */
    budget?: number;
    withdrawBread?: (target: number, slots: number) => Promise<void>;
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
    coinSpots?: readonly (readonly [number, number])[];
};

/** Resolve a total carried quantity. Never treat an action acknowledgement as a loaf. */
export async function ensureBread(ctx: QuestContext, target = 1, options: BreadOptions = {}) {
    if (!Number.isSafeInteger(target) || target < 1 || target > 28) throw new Error('Invalid bread target.');
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Bread acquisition requires fresh state from the same living player.');
        }
        return s;
    }
    const count = (id: number) => countItems(state().inventory, id);
    const deficit = () => Math.max(0, target - count(bread));
    const keep = new RegExp([options.keep?.source, options.reservedMeals?.source, '^(?:Bread|Coins|Bucket of wax)$'].filter(Boolean).join('|'), 'i');
    const bank = { keep, bank: options.bank ?? 'nearest', observeBank: options.observeBank, beforeBank: options.beforeBank };
    const root = { itemId: bread, goal: target + ' × Bread', target };
    const failed = new Map<string, string>();
    const reported = new Set<string>();
    let source = 'inventory', coinsSpent = 0;
    const reserveCoins = options.funding?.reserveCoins ?? 0;
    let priceBlocked = false;
    if (!Number.isSafeInteger(reserveCoins) || reserveCoins < 0 ||
        (options.budget !== undefined && (!Number.isSafeInteger(options.budget) || options.budget < 0))) {
        throw new Error('Invalid bread funding limits.');
    }
    const unpriced = reserveCoins > 0 || options.budget !== undefined ? 'Source cannot guarantee the order spending limit' : undefined;
    async function purchase(shop: Merchant) {
        const baker = shop.id === 'baker';
        const bulk = baker && target > 1;
        async function open() {
            if (shop.open) await shop.open(ctx);
            else {
                let opened = await bot.openShop(shop.npc);
                if (!opened.success) {
                    await sdk.waitForTicks(1);
                    if (!state().shop.isOpen) opened = await bot.openShop(shop.npc);
                    if (!opened.success && !state().shop.isOpen) throw new Error(opened.message);
                }
            }
            const listing = () => state().shop.shopItems.find(item => item.id === bread);
            let stock = listing();
            if (bulk && stock?.count === 0 && stock.buyPrice > 0 && stock.buyPrice <= 25) {
                await sdk.waitForCondition(s => !s.shop.isOpen || s.shop.shopItems.some(i => i.id === bread && i.count > 0),
                    75_000, { expectedTimeout: true });
                if (!state().shop.isOpen) throw new Error('Baker closed during restock.');
                stock = listing();
            }
            auditEvent('check', 'bread-shop-stock', { ...root, source, rowPresent: !!stock, stock: stock?.count,
                price: stock?.buyPrice, coins: count(coins), state: auditFrame(state()) });
        }
        // ardougne_east.inv starts the Baker with ten loaves. The shared
        // purchaser computes each successive price, closes the shop to obtain
        // the missing funds, then re-reads stock and the outstanding order.
        const receipt = await buyShopSupply(ctx, { ...shop, open, itemId: bread, ...(baker ? { baseStock: 10, shopDelta: 20 } : {}) }, deficit, {
            reserveCoins, maxUnitPrice: baker ? 25 : undefined,
            budget: options.budget === undefined ? undefined : Math.max(0, options.budget - coinsSpent),
            fundFullOrder: bulk,
            fund: baker ? options.funding?.fund ?? (amount => ensureQuestCoins(ctx, amount,
                { ...bank, slots: deficit() + Number(!count(coins)) }, options.coinSpots,
                { reserveBread: true, protectFood: !!options.reservedMeals })) : undefined,
        });
        coinsSpent += receipt.coinsSpent;
    }
    const sources: Source[] = [
        { id: 'bank', work: () => options.withdrawBread ? options.withdrawBread(target, deficit()) : prepareQuestStep(ctx, { ...bank, slots: deficit(),
            withdraw: [{ id: bread, name: 'Bread', count: target }] }) },
        { id: 'baker', work: () => purchase({ id: 'baker', npc: /^Baker$/i, tile: [2654, 3311] }) },
        { id: 'bakery-stall', blocked: () => thievingBreadBlocker(ctx, 'bread-stall', target),
            work: () => collectBakeryBread(ctx, target) },
        { id: 'watchman', blocked: () => thievingBreadBlocker(ctx, 'bread-watchman', target),
            work: () => pickpocketBread(ctx, target) },
        ...breadMerchants.map(shop => ({ id: shop.id, blocked: () => !shop.eligible(ctx) ? 'Merchant access unavailable'
            : count(coins) <= reserveCoins ? 'No coins for trade' : undefined, work: () => purchase(shop) })),
        { id: 'ground', blocked: () => canTakeGroundBread(ctx) ? undefined : 'Ground route unavailable',
            work: () => takeGroundBread(ctx) },
        { id: 'oven', blocked: () => unpriced ?? ((sdk.getSkill('Cooking')?.level ?? 0) >= 1 ? undefined : 'Requires Cooking 1'),
            work: () => bakeBread(ctx, keep) },
        ...breadDrops.map(drop => ({ id: drop.id, blocked: () => drop.id === 'imp' && unpriced ? unpriced :
            drop.eligible(ctx, options.reservedMeals) ? undefined : 'Unsafe or inaccessible encounter',
            work: () => drop.work(ctx, keep, options.reservedMeals) })),
        { id: 'kamen', blocked: () => unpriced ?? (canUseKamen(ctx) ? undefined : 'Requires local access, space and health or payment'),
            work: () => getKamenBread(ctx) },
    ];
    if (deficit() && state().inventory.length + deficit() > 28) {
        await prepareQuestStep(ctx, { ...bank, slots: deficit() });
    }
    while (deficit()) {
        const before = count(bread), requested = deficit();
        const step = nextRequirement<number, Source>(bread, {
            key: String, met: () => !deficit(), sources: () => sources,
            unavailable: (_, candidate) => {
                const reason = options.unavailable?.get(candidate.id) ?? failed.get(candidate.id) ?? candidate.blocked?.();
                if (reason === undefined) return false;
                const signature = candidate.id + ':' + reason;
                if (!reported.has(signature)) {
                    reported.add(signature);
                    auditEvent('decision', 'requirement-source-skipped', { ...root, source: candidate.id, reason,
                        path: [{ itemId: bread, source: candidate.id }], before, requested, state: auditFrame(state()) });
                }
                return true;
            },
        });
        if (!step) {
            // A positive balance smaller than one loaf cannot be fixed by
            // repeating an exhausted list of sources. Try cheaper alternatives first.
            if (options.budget !== undefined && (coinsSpent >= options.budget || priceBlocked)) {
                throw new Error('No affordable bread source. Still need ' + requested + ' × Bread with ' +
                    (options.budget - coinsSpent) + ' coins left in the budget.');
            }
            if (!failed.size) throw new Error('No eligible bread source. ' + [...reported].join(', '));
            questPhase('bread-waiting', { ...root, requested, failures: Object.fromEntries(failed) }, 'Waiting for bread supplies');
            await sdk.waitForTicks(10);
            failed.clear();
            reported.clear();
            continue;
        }
        source = step.source.id;
        const parameters = { ...root, source, requested, before, path: step.path, state: auditFrame(state()) };
        questPhase('bread-acquisition', parameters, 'Obtaining bread from ' + source);
        auditEvent('decision', 'requirement-source', parameters);
        let reason: string | undefined;
        if (source !== 'bank') await options.beforeTravel?.();
        const balance = count(coins);
        if (!deficit()) break;
        try {
            await step.source.work();
        } catch (error) {
            state();
            if (error instanceof BreadReturnError || error instanceof TaskUpdateAccepted) throw error;
            if (error instanceof ShopSupplyError && error.reason === 'price-limit') priceBlocked = true;
            reason = String(error);
        }
        await sdk.waitForTicks(1);
        if (source === 'oven' || source === 'kamen' || source === 'imp') coinsSpent += Math.max(0, balance - count(coins));
        const after = count(bread), acquired = after - before, remaining = deficit();
        if (remaining && (acquired <= 0 || reason)) {
            reason ??= 'No bread received';
            failed.set(source, reason);
        }
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...parameters, after, acquired, remaining, reason, outcome: !remaining ? 'complete' : acquired > 0 ? 'partial' : 'failed',
            resultState: auditFrame(state()), coinsSpent,
        });
        if (remaining) await options.checkpoint?.();
    }
    auditEvent('milestone', 'requirement-satisfied', { ...root, source, carried: count(bread), state: auditFrame(state()) });
    return { source, coinsSpent };
}
