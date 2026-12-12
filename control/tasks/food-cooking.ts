import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { ovens } from './bread-baking';
import { onKaramja } from './bread-merchants';
import type { FoodSource } from './food';
import { foodDropBlocker, gatherFoodDrop } from './food-drops';
import { buyLocalFood, leaveFishMarket, localFoodBlocker, rawFoodShops } from './food-merchants';
import { buyFood } from './food-shop';
import { inGnomeStronghold } from './gnome-stronghold';
import { questFood } from './quests/quest-combat';
import { itemNamed, lootFromNpc, prepareQuestStep, travel, type QuestContext } from './quests/shared';
import { TaskUpdateAccepted } from './update-checkpoint';

// skill_cooking/configs/cooking_source/cooking_generic.dbrow, in fallback order.
const recipes = [
    { raw: 2132, cooked: 2142, burnt: 2146, level: 1, name: 'Raw beef' },
    { raw: 2138, cooked: 2140, burnt: 2144, level: 1, name: 'Raw chicken' },
    { raw: 331, cooked: 329, burnt: 343, level: 25, name: 'Raw salmon' },
    { raw: 335, cooked: 333, burnt: 343, level: 15, name: 'Raw trout' },
    { raw: 359, cooked: 361, burnt: 367, level: 30, name: 'Raw tuna' },
    { raw: 371, cooked: 373, burnt: 375, level: 45, name: 'Raw swordfish' },
    { raw: 377, cooked: 379, burnt: 381, level: 40, name: 'Raw lobster' },
    { raw: 383, cooked: 385, burnt: 387, level: 80, name: 'Raw shark' },
    { raw: 2134, cooked: 2142, burnt: 2146, level: 1, name: 'Raw rat meat' },
    { raw: 2136, cooked: 2142, burnt: 2146, level: 1, name: 'Raw bear meat' },
] as const;
export { recipes as cookingRecipes };
type Recipe = typeof recipes[number];

function checkLife({ sdk }: QuestContext) {
    const life = sdk.getState()?.player?.lifeId;
    return () => {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Cooking requires fresh state from the same living player.');
        }
        return s.player;
    };
}

/** Try another range only while the same raw unit is still available. */
export async function cookAtRange(ctx: QuestContext, raw: number, cooked: number, burnt: number): Promise<void> {
    const { bot, sdk } = ctx;
    const player = checkLife(ctx);
    const start = player();
    const distance = ([x, z]: readonly [number, number]) =>
        Math.max(Math.abs(start.worldX - x), Math.abs(start.worldZ - z));
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const before = count(raw), meals = count(cooked), waste = count(burnt);
    if (!before) throw new Error(`Missing raw item ${raw}.`);
    const inGuild = start.level === 0 && start.worldX >= 2584 && start.worldX <= 2619 &&
        start.worldZ >= 3394 && start.worldZ <= 3426 && (sdk.getSkill('Fishing')?.level ?? 0) >= 68;
    // The two Grand Tree ranges are on the same upper floor as the grocers.
    const level = start.level === 1 && inGnomeStronghold(ctx) ? 1 : 0;
    const ranges: (readonly [number, number])[] = level === 1 ? [[2448, 3510], [2482, 3479]] :
        onKaramja(ctx) ? [[2787, 3191], [2814, 3161]] : [...ovens];
    if (inGuild) ranges.push([2616, 3396]);
    for (const tile of ranges.sort((a, b) => distance(a) - distance(b))) {
        let reason: string | undefined;
        try {
            await travel(ctx, ...tile, 2, level);
            if (player().level !== level) throw new Error('Wrong floor for range.');
            const range = (await sdk.scanNearbyLocs(8)).find(loc =>
                loc.id === 2728 && loc.level === level && loc.x === tile[0] && loc.z === tile[1]);
            player();
            const item = sdk.getInventory().find(i => i.id === raw);
            if (!range) throw new Error('Range unavailable.');
            if (!item || count(raw) !== before) throw new Error('Raw stock changed during travel.');
            const result = await bot.useItemOnLoc(item, range);
            player();
            if (!result.success) reason = result.message;
            if (count(raw) === before && result.success) {
                await sdk.waitForCondition(() => count(raw) < before, 8_000, { expectedTimeout: true });
            }
        } catch (error) {
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = String(error);
        }
        player();
        const consumed = before - count(raw), acquired = count(cooked) - meals, burned = count(burnt) - waste;
        const success = consumed === 1 && acquired === 1;
        auditEvent(success ? 'milestone' : 'setback', 'food-cooking', {
            raw, cooked, burnt, requested: 1, tile, level, consumed, acquired, burned, reason, state: auditFrame(sdk.getState()),
        });
        if (success) return;
        if (burned > 0) throw new Error(`Burned ${raw} while cooking ${cooked}.`);
        if (consumed || acquired) throw new Error(`Could not verify one ${raw} converted to ${cooked}.`);
    }
    throw new Error(`No available range cooked ${raw}.`);
}

export function cookingSources(ctx: QuestContext, keep: RegExp,
    stock?: () => ReadonlyMap<number, number> | undefined): FoodSource[] {
    const { sdk } = ctx;
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const protect = new RegExp(`${keep.source}|${questFood.source}|^(?:Coins|Bucket of wax)$`, 'i');
    let snapshot = stock?.(), observed = snapshot;
    const bank = () => {
        // A new shared bank visit supersedes our last ingredient withdrawal.
        const latest = stock?.();
        if (latest !== snapshot) observed = snapshot = latest;
        return observed;
    };
    const level = () => sdk.getSkill('Cooking')?.level ?? 0;
    function source(id: string, recipe: Recipe, unavailable: () => string | undefined,
        getRaw: (check: ReturnType<typeof checkLife>) => Promise<void>, island = false): FoodSource {
        const { raw, cooked, burnt } = recipe;
        const blocked = () => {
            if (level() < recipe.level) return `Requires Cooking ${recipe.level}.`;
            if (!island && onKaramja(ctx)) return 'Mainland range unavailable.';
            return unavailable();
        };
        return { id, blocked, work: async () => {
            const check = checkLife(ctx);
            check();
            const reason = blocked();
            if (reason) throw new Error(reason);
            const before = count(raw);
            if (!before) await getRaw(check);
            check();
            const after = count(raw);
            auditEvent(after ? 'check' : 'setback', 'food-cooking-input', {
                source: id, raw, cooked, before, after, requested: Number(!before), acquired: after - before,
                path: [id, raw, cooked], state: auditFrame(sdk.getState()),
            });
            if (!after) throw new Error(`No ${recipe.name} obtained from ${id}.`);
            if (level() < recipe.level) throw new Error(`Requires Cooking ${recipe.level}.`);
            await cookAtRange(ctx, raw, cooked, burnt);
        } };
    }

    // One bank observation covers all recipes, even when the caller did not visit a bank.
    const stocked = recipes.map(recipe => {
        const { raw, name } = recipe;
        return source(`cook-${raw}`, recipe, () => {
            if (count(raw)) return;
            const known = bank();
            if (known && !known.get(raw)) return `No carried or banked ${name}.`;
            if (!known && recipes.some(r => level() >= r.level && count(r.raw))) return 'Other raw food already carried.';
        }, () => prepareQuestStep(ctx, {
            bank: 'nearest', keep: protect, withdraw: [{ id: raw, name, count: 1 }],
            observeBank: rows => { observed = new Map(rows.map(row => [row.id, row.count])); },
        }));
    });
    const merchant = (recipe: Recipe, local: boolean) => {
        const { raw } = recipe;
        const id = (local ? 'gerrant-' : 'wydin-') + raw;
        const npc = local ? /^Gerrant$/i : /^Wydin$/i;
        const tile = local ? [3013, 3225] as const : [3014, 3204] as const;
        return source(id, recipe, () => {
            if (count(raw)) return 'Raw ingredient already carried.';
            if (!count(995)) return 'No coins for raw food.';
            // Only check Gerrant for player-sold fish when he is already nearby.
            if (local && !sdk.getState()?.nearbyNpcs.some(n => n.id === 558 && n.reachable !== false)) {
                return 'Gerrant not nearby.';
            }
        }, () => buyFood(ctx, { id, npc, tile, itemId: raw }, () => Number(!count(raw))));
    };
    const localShops = rawFoodShops.map(shop => {
        const recipe = recipes.find(r => r.raw === shop.itemId)!;
        return source(shop.id, recipe, () => count(recipe.raw) ? 'Raw ingredient already carried.' :
            localFoodBlocker(ctx, shop), async check => {
            await buyLocalFood(ctx, shop, () => Number(!count(recipe.raw)));
            check();
            if (count(recipe.raw)) await leaveFishMarket(ctx, shop);
        }, shop.key === 'shilo');
    });
    const farm = (id: 'cow' | 'chicken', recipe: Recipe, x: number, z: number) => {
        const { raw, name } = recipe;
        const unsafe = () => {
            const player = sdk.getState()?.player;
            if (!player || player.isDead || player.hp <= 4 || player.combat.inCombat) return 'Unsafe farm encounter.';
        };
        return source(id, recipe, () => count(raw) ? 'Raw ingredient already carried.' : unsafe(), async check => {
            await travel(ctx, x, z, 3);
            check();
            await lootFromNpc(ctx, itemNamed(name), itemNamed(id), x, z, 1, {
                itemId: raw,
                beforeAttack: async () => {
                    check();
                    const reason = unsafe();
                    if (reason) throw new Error(reason);
                },
            });
        });
    };
    const drop = (key: string, recipe: Recipe, ids: readonly number[], hp: number) => {
        const id = 'drop-' + key + '-' + recipe.raw;
        return source(id, recipe, () => {
            if (count(recipe.raw)) return 'Raw ingredient already carried.';
            const s = sdk.getState();
            if (key === 'werewolf' && (s?.questJournal?.[8115] !== 'complete' ||
                s.equipment.some(i => i.id === 2952))) return 'Cannot fight the Canifis wolf form';
            return foodDropBlocker(ctx, ids, recipe.raw, hp);
        }, () => gatherFoodDrop(ctx, id, ids, recipe.raw, hp));
    };
    const canifis = Array.from({ length: 12 }, (_, i) => 1024 + i);
    return [
        ...stocked,
        merchant(recipes[0], false), merchant(recipes[1], false),
        ...[335, 331, 359, 377, 371].map(raw => merchant(recipes.find(r => r.raw === raw)!, true)),
        ...localShops,
        farm('cow', recipes[0], 3243, 3295), farm('chicken', recipes[1], 3228, 3298),
        drop('imp', recipes[1], [708], 10), drop('giant-rat', recipes[8], [86, 87], 12),
        drop('bear', recipes[9], [105, 106], 28),
        ...[recipes[0], recipes[1], recipes[9]].map(recipe => drop('werewolf', recipe, canifis, 50)),
    ];
}
