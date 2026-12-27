import type { ScriptContext } from '../../sdk/runner';
import type { PurchaseFunding } from './shop-supply';
import type { TaskCheckpoint } from './update-checkpoint';
import { openNearestQuestBank } from './quests/shared';
import { fishRecipes } from '../../sdk/fish-recipes';
import { countItems } from '../../sdk/action-quantity';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { auditEvent } from '../../sdk/audit-trace';
import { cookingReceipt } from './food-cooking';
import { questSkill } from './quests/quest-combat';
import { questPhase, travel, type QuestContext } from './quests/shared';
import { toolkitLoc } from './quests/toolkit-quest';

const count = ({ sdk }: QuestContext, id: number) => countItems(sdk.getInventory(), id);

export async function makeRiverFish(ctx: QuestContext, target: number, options: {
    prepareTackle: (minimum: number) => Promise<void>;
    reload: () => Promise<void>;
    product?: 'trout' | 'salmon';
    questPhaseNames?: boolean;
    cook?: boolean;
    checkpoint?: () => Promise<void>;
}) {
    const { bot, sdk } = ctx;
    const recipe = fishRecipes[options.product ?? 'trout'];
    const other = options.product === 'salmon' ? fishRecipes.trout.raw : fishRecipes.salmon.raw;
    const fishingLevel = options.product === 'salmon' ? 30 : 20;
    const output = options.cook === false ? recipe.raw : recipe.cooked;
    const life = sdk.getState()?.player?.lifeId;
    function check() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || sdk.getStateAge() > 10000)
            throw new Error('River fishing needs the same living player.');
    }
    if (count(ctx, output) >= target) return;
    if (options.cook !== false && questSkill(ctx, 'Cooking') < recipe.level) throw new Error('Cooking level too low for ' + recipe.name);
    const fish = async (target: number) => {
        if (count(ctx, recipe.raw) >= target) return;
        // Burnt banked trout may create the first need to fish.
        if (questSkill(ctx, 'Fishing') < fishingLevel) {
            await options.reload();
            return;
        }
        await options.prepareTackle(target - count(ctx, recipe.raw));
        questPhase(options.questPhaseNames ? 'death-plateau-fish-trout' : 'river-fishing', 'Fly-fish at Seers’ Village');
        await travel(ctx, 2716, 3531);
        let castsWithoutTrout = 0;
        while (count(ctx, recipe.raw) < target) {
            check();
            if (sdk.getInventory().length >= 28) throw new Error('No space for the requested river fish.');
            const spot = await sdk.waitForCondition(s => s.nearbyNpcs.some(npc => npc.id === 315), 8000)
                .then(s => s.nearbyNpcs.filter(npc => npc.id === 315).sort((a, b) => a.distance - b.distance)[0]!);
            const raw = count(ctx, recipe.raw);
            const salmon = count(ctx, other);
            const lure = spot.optionsWithIndex.find(option => /^lure$/i.test(option.text));
            if (!lure) throw new Error('Could not find the Lure option at the Seers’ Village fishing spot.');
            const action = await sdk.sendInteractNpc(spot.index, lure.opIndex);
            if (!action.success) throw new Error(action.message);
            await sdk.waitForCondition(() => count(ctx, recipe.raw) > raw || count(ctx, other) > salmon, 18_000)
                .catch(() => null);
            check();
            if (count(ctx, recipe.raw) > raw) castsWithoutTrout = 0;
            else if (++castsWithoutTrout >= 20) throw new Error('Fishing has produced no trout after repeated lure attempts.');
            for (let surplus = count(ctx, other) - salmon; surplus > 0; surplus--) {
                const fresh = sdk.getInventory().findLast(item => item.id === other);
                if (!fresh) break;
                const dropped = await bot.dropItem(fresh, 1);
                if (!dropped.success) throw new Error(dropped.message);
            }
            await options.checkpoint?.();
            if (!count(ctx, 314) && count(ctx, recipe.raw) < target) {
                await options.prepareTackle(target - count(ctx, recipe.raw));
                questPhase(options.questPhaseNames ? 'death-plateau-fish-trout' : 'river-fishing', 'Return to Seers’ Village for the remaining fish');
                await travel(ctx, 2716, 3531);
            }
        }
    };

    if (options.cook === false) {
        await fish(target);
        if (count(ctx, output) < target) throw new Error('Raw river fish target not met.');
        return;
    }
    let batchesWithoutProgress = 0;
    while (count(ctx, recipe.cooked) < target) {
        check();
        let confirmedBurns = 0;
        const cooked = count(ctx, recipe.cooked);
        await fish(target - cooked);
        questPhase(options.questPhaseNames ? 'death-plateau-cook-trout' : 'river-cooking', 'Cook fish at the Burthorpe campfire');
        await travel(ctx, 2893, 3531, 0);
        const fire = await toolkitLoc(ctx, 2893, 3532, [2732]);
        while (count(ctx, recipe.raw) && count(ctx, recipe.cooked) < target) {
            check();
            const snapshot = sdk.getInventory().map(item => ({ ...item }));
            const before = count(ctx, recipe.raw);
            const burnt = count(ctx, recipe.burnt);
            const trout = sdk.getInventory().find(item => item.id === recipe.raw)!;
            const applied = await sdk.sendUseItemOnLoc(trout.slot, fire.x, fire.z, fire.id);
            if (!applied.success) throw new Error(applied.message);
            await sdk.waitForCondition(() => count(ctx, recipe.raw) < before, 8000);
            check();
            let receipt = cookingReceipt(snapshot, sdk.getInventory(), recipe);
            if (receipt.consumed !== receipt.acquired + receipt.burned) {
                await sdk.waitForCondition(state => {
                    const r = cookingReceipt(snapshot, state.inventory, recipe);
                    return r.consumed > 0 && r.consumed === r.acquired + r.burned;
                }, 5000);
                check();
                receipt = cookingReceipt(snapshot, sdk.getInventory(), recipe);
            }
            check();
            if (receipt.consumed !== receipt.acquired + receipt.burned || receipt.consumed < 1 ||
                receipt.acquired < 0 || receipt.burned < 0)
                throw new Error('Unverified river fish cooking receipt.');
            auditEvent('check', 'river-fish-cooking', { tick: sdk.getState()?.tick,
                raw: recipe.raw, cooked: recipe.cooked, burnt: recipe.burnt, ...receipt });
            confirmedBurns += receipt.burned;
            if (count(ctx, recipe.burnt) > burnt) {
                const fish = sdk.getInventory().findLast(item => item.id === recipe.burnt)!;
                const dropped = await bot.dropItem(fish, 1);
                if (!dropped.success) throw new Error(dropped.message);
            }
            await options.checkpoint?.();
        }
        // A balanced burn spent real ingredients. Reacquire the remaining
        // deficit while the source is viable, even after several unlucky rolls.
        if (count(ctx, recipe.cooked) > cooked || confirmedBurns > 0) batchesWithoutProgress = 0;
        else if (++batchesWithoutProgress >= 4) throw new Error('No verified river fish cooking progress after four batches.');
    }
}


/** Shared item-provider bank batch. Quest callers use the same action worker
 * with their existing protected loadout and legal return callback. */
export async function produceRiverFish(ctx: ScriptContext, product: 'trout' | 'salmon', cook: boolean,
    target: number, funding: PurchaseFunding, checkpoint?: TaskCheckpoint) {
    const { sdk, bot } = ctx;
    const recipe = fishRecipes[product];
    const id = cook ? recipe.cooked : recipe.raw;
    const bankCount = (itemId: number) => sdk.getBankItems().filter(row => row.id === itemId)
        .reduce((n, row) => n + row.count, 0);
    const { fishSharks } = await import('./fish-sharks');
    const train = async (skill: 'Fishing' | 'Cooking', level: number) => {
        if (questSkill(ctx, skill) >= level) return;
        await fishSharks(ctx, skill === 'Cooking', checkpoint, 'catherby', undefined, { skill, level },
            { preservePack: true, inline: true, reserveCoins: funding.reserveCoins });
        await openNearestQuestBank(ctx);
    };
    await openNearestQuestBank(ctx);
    if (bankCount(id) >= target) return;
    if (cook) await train('Cooking', recipe.level);
    // A raw stock sufficient for the entire target needs no Fishing training.
    if (!cook || bankCount(recipe.raw) + count(ctx, recipe.raw) < target - bankCount(id) - count(ctx, id))
        await train('Fishing', product === 'trout' ? 20 : 30);
    const before = bankCount(id);
    const keep = sdk.getInventory().filter(row => row.id === id);
    if (keep.length) {
        const result = await bot.depositItem(keep[0]!, -1);
        if (!result.success || count(ctx, id)) throw new Error('Could not bank carried river fish.');
        await sdk.waitForCondition(state => state.bank.isOpen && state.bank.items.some(row => row.id === id && row.count >= before + keep.reduce((n, row) => n + row.count, 0)));
    }
    const remaining = target - bankCount(id);
    if (remaining <= 0) return;
    const rawHeld = cook ? count(ctx, recipe.raw) : 0;
    const batch = Math.min(remaining, rawHeld + Math.max(0, 28 - sdk.getInventory().length -
        Number(!count(ctx, 309)) - Number(!count(ctx, 314)) - 1));
    if (batch <= 0) throw new Error('No space for a river fish batch.');
    const take = cook ? Math.min(Math.max(0, batch - rawHeld), bankCount(recipe.raw)) : 0;
    if (take) {
        const row = sdk.getBankItems().find(item => item.id === recipe.raw)!;
        const result = await bot.withdrawItem(row, take, { asNote: false });
        if (!result.success || count(ctx, recipe.raw) !== rawHeld + take) throw new Error('Unverified river fish input withdrawal.');
    }
    const tackle = async (minimum: number) => {
        const { advanceItemRequirements } = await import('./item-providers');
        await openNearestQuestBank(ctx);
        for (const [itemId, quantity] of [[309, 1], [314, minimum]] as const) {
            while (count(ctx, itemId) < quantity) {
                const step = await advanceItemRequirements(ctx, [{ itemId, quantity, location: 'inventory' }],
                    { checkpoint, reserveCoins: funding.reserveCoins });
                if (step === 'inspect-bank') await openNearestQuestBank(ctx);
                else if (step !== 'recheck' && step !== 'satisfied') throw new Error('Unresolved river fishing tackle.');
            }
        }
        if (sdk.isBankOpen()) await bot.closeBank();
    };
    await bot.closeBank();
    await makeRiverFish(ctx, batch, { product, cook, prepareTackle: tackle, checkpoint,
        reload: async () => { await openNearestQuestBank(ctx); await train('Fishing', product === 'trout' ? 20 : 30); await bot.closeBank(); } });
    await openNearestQuestBank(ctx);
    const old = bankCount(id), carried = count(ctx, id);
    const result = await bot.depositItem(sdk.getInventory().find(row => row.id === id)!, -1);
    if (!result.success || count(ctx, id)) throw new Error('Could not bank the river catch.');
    await sdk.waitForCondition(state => state.bank.isOpen && state.bank.items.some(row => row.id === id && row.count >= old + carried));
}
