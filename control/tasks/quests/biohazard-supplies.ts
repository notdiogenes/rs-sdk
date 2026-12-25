import { pocketCooldown } from '../pickpocket-timing';
import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { bankLocations } from '../../bank-locations';
import { resolveItemSupply } from '../supply-sources';
import { itemNamed, prepareQuestStep, questPhase, talk, walk, type QuestContext } from './shared';

export const biohazardKit = { sword: 1279, priestTop: 426, priestBottom: 428, cake: 1891, cakes: 8 } as const;
const sword = { id: biohazardKit.sword, name: 'Iron sword', count: 1 };
const robes = [[biohazardKit.priestTop, 1], [biohazardKit.priestBottom, 1]] as const;
const coinsId = 995;
const cakesId = biohazardKit.cake;
const cakeTarget = biohazardKit.cakes;
const coinTarget = 210;
const questItems = new Set([415, 416, 417, 418, 419, 420, 422, 423, 424, 425, 426, 428, 430, 1984, sword.id, coinsId]);

export function biohazardRobesReady({ sdk }: QuestContext) {
    return robes.every(([id]) => sdk.getInventory().some(item => item.id === id) || sdk.getEquipment().some(item => item.id === id));
}

function keepQuestItems(ctx: QuestContext, keepCakes = false) {
    const names = ctx.sdk.getInventory()
        .filter(item => questItems.has(item.id) || (keepCakes && item.id === cakesId))
        .map(item => itemNamed(item.name).source);
    return new RegExp(names.length ? names.join('|') : '(?!)', 'i');
}

export async function makeBiohazardRoom(ctx: QuestContext, slots: number, preserveKit = false) {
    const inventory = ctx.sdk.getInventory();
    if (28 - inventory.length >= slots) return;
    const bank = (ctx.sdk.getState()?.player?.worldX ?? 2615) < 2800 ? bankLocations.ardougne : bankLocations.west;
    const cakes = inventory.filter(item => item.id === cakesId).length;
    const keepCakes = preserveKit && cakes < cakeTarget + slots;
    await prepareQuestStep(ctx, { slots, keep: keepQuestItems(ctx, keepCakes), bank: [bank.x, bank.z] });
}

export async function prepareBiohazardSupplies(ctx: QuestContext, fight = true) {
    const { bot, sdk } = ctx;
    const count = (id: number) => sdk.getInventory().filter(item => item.id === id).reduce((sum, item) => sum + item.count, 0);
    const worn = (id: number) => sdk.getEquipment().some(item => item.id === id);
    const has = (id: number) => count(id) > 0 || worn(id);
    const hasWeapon = () => has(sword.id);
    const hasRobes = () => biohazardRobesReady(ctx);
    const thieving = () => sdk.getSkill('Thieving')?.baseLevel ?? 0;
    const life = sdk.getState()?.player?.lifeId;
    const audit = (name: string, data: object) => auditEvent('check', 'biohazard-supplies-' + name, data);

    function player() {
        throwIfExecutionAborted();
        const p = sdk.getState()?.player;
        if (!p || p.isDead || p.lifeId !== life) throw new Error('The player is unavailable during Biohazard preparation.');
        return p;
    }

    const retreatAt = () => Math.min(12, Math.max(2, player().maxHp - 2));
    const recoveryTarget = () => Math.min(18, player().maxHp);

    function requireState(condition: unknown, message: string): asserts condition {
        if (!condition) throw new Error(message);
    }

    async function fund(force = false) {
        if (!force && count(coinsId) >= 12) return;
        const acquire = () => pickpocketCoins(coinTarget, { x: 3194, z: 3396, city: 'Varrock' }, 'coins-earned');
        // The bakery also needs the Thieving level, regardless of cash in hand.
        if (count(coinsId) >= coinTarget && thieving() < 5) {
            await acquire();
            return;
        }
        await resolveItemSupply(ctx, {
            name: 'Biohazard supply coins', itemId: coinsId, target: coinTarget, count: () => count(coinsId),
            sources: [{ id: 'pickpocket-varrock-townspeople', acquire }],
        });
    }

    async function pickpocketCoins(target: number, spot: { x: number; z: number; city: string },
        phase: 'coins-earned' | 'recovery-coins-earned') {
        await walk(ctx, spot.x, spot.z, 2);
        const initial = count(coinsId);
        let stuns = 0;
        let attemptsWithoutMoney = 0;
        while (count(coinsId) < target || thieving() < 5) {
            while (player().hp <= 6) {
                await sdk.sendCloseModal();
                audit('waiting-for-health', { source: spot.city, hp: player().hp });
                await sdk.waitForTicks(50);
            }
            const npc = sdk.getNearbyNpcs().filter(npc => /^(man|woman)$/i.test(npc.name) && npc.reachable !== false &&
                npc.optionsWithIndex.some(option => /pickpocket/i.test(option.text))).sort((a, b) => a.distance - b.distance)[0];
            if (!npc) {
                audit('pickpocket-target-unavailable', { coins: count(coinsId) });
                await walk(ctx, spot.x, spot.z, 2);
                await sdk.waitForTicks(8);
                continue;
            }

            const before = count(coinsId);
            const result = await bot.pickpocketNpc(npc);
            if (result.reason === 'stunned') stuns++;
            await sdk.waitForTicks(result.reason === 'stunned' ? pocketCooldown(result, npc.name, sdk.getState()!.tick) : 1);
            const balance = count(coinsId);
            if (balance > before) {
                attemptsWithoutMoney = 0;
                if (balance % 30 === 0) audit('coin-progress', { coins: balance, thieving: thieving(), stuns });
            } else if (++attemptsWithoutMoney % 10 === 0) {
                audit('pickpocket-retry', { coins: balance, stuns, message: result.message });
            }
        }
        audit(phase, { source: `Pickpocketing ${spot.city} townspeople`, coins: count(coinsId),
            earned: count(coinsId) - initial, thieving: thieving(), stuns });
    }

    type Shop = { x: number; z: number; merchant: RegExp; tradeChoice?: RegExp };
    const swordShop = { x: 3203, z: 3397, merchant: /^shop (keeper|assistant)$/i };
    const clothesShops = [{ x: 3204, z: 3417, merchant: /^thessalia$/i },
        { x: 3282, z: 3398, merchant: /fancy dress shop owner/i }];
    const baker = { x: 2654, z: 3311, merchant: /^baker$/i };
    const adventurer = { x: 2614, z: 3295, merchant: /^(aemad|kortan)$/i, tradeChoice: /^oh that sounds interesting\.$/i };
    const teaSeller = { x: 3271, z: 3411, merchant: /^tea seller$/i };
    const bread = 2309;
    const meat = 2142;
    const tea = 1978;
    const healingFood = [bread, meat, tea, 1893, 1895, 1901];

    async function clearShopModal() {
        const frame = sdk.getState();
        if (frame?.shop.isOpen) await bot.closeShop();
        // A trade action can leave an NPC dialogue behind even when it never opens a shop.
        const modal = sdk.getState();
        if (modal?.dialog.isOpen || modal?.interface?.isOpen || modal?.shop.isOpen) {
            await sdk.sendCloseModal();
            await sdk.waitForTicks(2);
        }
    }

    async function buy(shop: Shop, targets: readonly (readonly [id: number, quantity: number])[], phase: string) {
        const reached = await bot.travelTo({ x: shop.x, z: shop.z, level: 0 }, { tolerance: 3 });
        if (!reached.success) {
            audit('shop-route-retry', { x: shop.x, z: shop.z, message: reached.message });
            return;
        }
        try {
            const opened = await bot.openShop(shop.merchant);
            if (!opened.success) {
                const hadDialogue = sdk.getState()?.dialog.isOpen;
                audit('shop-open-retry', { x: shop.x, z: shop.z, message: opened.message, hadDialogue });
                await clearShopModal();
                if (!shop.tradeChoice) return;
                try {
                    await talk(ctx, shop.merchant, [shop.tradeChoice], 8);
                } catch (error) {
                    throwIfExecutionAborted();
                    audit('shop-dialogue-retry', { merchant: shop.merchant.source, message: String(error) });
                    return;
                }
                if (!sdk.getState()?.shop.isOpen) return;
                audit('shop-opened-through-dialogue', { merchant: shop.merchant.source });
            }
            for (const [id, target] of targets) {
                const before = count(id);
                const coinsBefore = count(coinsId);
                const current = sdk.getState()?.shop;
                const stock = current?.shopItems.find(item => item.id === id && item.count > 0);
                if (!stock || target <= before || stock.buyPrice <= 0 || stock.buyPrice > coinsBefore) continue;
                const result = await bot.buyFromShop(stock, Math.min(target - before, stock.count, Math.floor(coinsBefore / stock.buyPrice)));
                const quantity = count(id) - before;
                if (quantity > 0) audit(phase, { source: current?.title, id, quantity, coinsPaid: coinsBefore - count(coinsId) });
                else audit('purchase-retry', { source: current?.title, id, message: result.message });
            }
        } finally {
            await clearShopModal();
        }
    }

    async function purchaseKit() {
        if (fight) await resolveItemSupply(ctx, {
            name: 'Iron sword', itemId: sword.id, count: () => Number(hasWeapon()),
            sources: [{
                id: 'varrock-sword-shop',
                acquire: async () => {
                    while (!hasWeapon()) {
                        player();
                        await fund();
                        await buy(swordShop, [[sword.id, 1]], 'item-purchased');
                        if (!hasWeapon()) await sdk.waitForTicks(25);
                    }
                },
            }],
        });
        while (fight && !worn(sword.id)) {
            const weapon = sdk.getInventory().find(item => item.id === sword.id);
            requireState(weapon, 'The purchased iron sword disappeared before equipping.');
            const equipped = await bot.equipItem(weapon);
            if (!equipped.success) audit('equip-retry', { message: equipped.message });
            await sdk.waitForTicks(2);
        }
        while (!hasRobes()) {
            player();
            await fund();
            await resolveItemSupply(ctx, {
                name: 'Biohazard priest garments', target: robes.length,
                count: () => robes.filter(([id]) => has(id)).length,
                sources: clothesShops.map(shop => ({
                    id: shop === clothesShops[0] ? 'thessalia-priest-garments' : 'varrock-fancy-dress-priest-garments',
                    acquire: () => buy(shop, robes.filter(([id]) => !has(id)), 'item-purchased'),
                })),
            });
            if (!hasRobes()) await sdk.waitForTicks(25);
        }
    }

    async function eatReserve() {
        const food = sdk.getInventory().find(item => healingFood.includes(item.id));
        if (!food) return false;
        const before = count(food.id);
        const ate = await bot.eatFood(food);
        if (count(food.id) < before) audit('ate-food', { id: food.id, remaining: count(food.id), hp: player().hp });
        else if (!ate.success) audit('eat-retry', { id: food.id, message: ate.message });
        await sdk.waitForTicks(2);
        return true;
    }

    async function recoverHealth() {
        audit('recovering-health', { hp: player().hp, cakes: count(cakesId) });
        await clearShopModal();
        while (player().hp < recoveryTarget() && await eatReserve()) { /* Use spare food before leaving the market. */ }
        if (player().hp >= recoveryTarget()) return;

        // Do not wait under attack. At the safe tile, each wait also gives the shop time to restock.
        const escaped = await bot.walkTo(2677, 3320, 2);
        if (!escaped.success) {
            audit('bakery-retreat-retry', { message: escaped.message });
            await sdk.waitForTicks(2);
            return;
        }

        while (player().hp < recoveryTarget()) {
            if (await eatReserve()) continue;
            if (count(coinsId) < 12) {
                await resolveItemSupply(ctx, {
                    name: 'Biohazard recovery coins', itemId: coinsId, target: 30, count: () => count(coinsId),
                    sources: [{
                        id: 'pickpocket-east-ardougne-townspeople',
                        acquire: () => pickpocketCoins(30, { x: 2621, z: 3293, city: 'East Ardougne' }, 'recovery-coins-earned'),
                    }],
                });
            }
            await buyReserve(adventurer, meat, 'Cooked meat', 2);
            if (await eatReserve()) continue;

            // Restock and regeneration need a clear interface. Revisit the food source on the next pass.
            await sdk.sendCloseModal();
            await sdk.waitForTicks(2);
            if (player().hp >= recoveryTarget()) break;
            audit('waiting-for-health', { source: 'outside the market', hp: player().hp, tick: sdk.getState()?.tick });
            await sdk.waitForTicks(40);
        }
    }

    async function buyReserve(shop: Shop, id: number, name: string, target: number) {
        await resolveItemSupply(ctx, {
            name, itemId: id, target, count: () => count(id),
            sources: [{
                id: `recovery-shop-${shop.x}-${shop.z}`,
                acquire: () => buy(shop, [[id, target]], 'recovery-food-purchased'),
            }],
        });
    }

    async function acquireCakes() {
        if (thieving() < 5 || count(coinsId) < 12) await fund(thieving() < 5);
        // Buy healing independently of Ardougne stall and adventurer stock.
        await buyReserve(teaSeller, tea, 'Cup of tea', 5);
        audit('travelling-to-bakery', { destination: 'East Ardougne' });
        // Stock a little healing before theft makes the baker refuse trade.
        await buyReserve(adventurer, meat, 'Cooked meat', 2);
        await buyReserve(baker, bread, 'Bread', 2);
        const stands = [
            { x: 2668, z: 3312, stallX: 2667, stallZ: 3310 },
            { x: 2666, z: 3310, stallX: 2667, stallZ: 3310 },
            { x: 2654, z: 3312, stallX: 2655, stallZ: 3311 },
        ];
        let standIndex = 0;
        let dryAttempts = 0;
        while (count(cakesId) < cakeTarget) {
            if (player().hp <= retreatAt()) {
                await recoverHealth();
                standIndex = (standIndex + 1) % stands.length;
                dryAttempts = 0;
                if (player().hp <= retreatAt()) continue;
            }
            const stand = stands[standIndex]!;
            const reached = await bot.walkTo(stand.x, stand.z, 0);
            if (!reached.success) {
                audit('bakery-approach-retry', { stand, message: reached.message });
                standIndex = (standIndex + 1) % stands.length;
                await sdk.waitForTicks(2);
                continue;
            }

            const lastDamage = player().combat.lastDamageTick;
            if (lastDamage >= 0 && (sdk.getState()?.tick ?? 0) - lastDamage < 10) {
                // Give auto-retaliation and the combat cooldown a chance to finish.
                // Recheck health every few ticks while a guard is attacking.
                await sdk.waitForTicks(4);
                continue;
            }

            // Keep a free inventory slot by using or dropping incidental stall loot.
            if (sdk.getInventory().length >= 27) {
                const spare = sdk.getInventory().find(item => /^empty cup$/i.test(item.name))
                    ?? sdk.getInventory().find(item => healingFood.includes(item.id));
                requireState(spare, 'No incidental food can be cleared for another cake.');
                if (healingFood.includes(spare.id) && player().hp <= 21) await eatReserve();
                else {
                    const dropped = await bot.dropItem(spare, 1);
                    if (dropped.success) audit('cleared-incidental-food', { id: spare.id });
                }
            }

            const loc = (await sdk.scanNearbyLocs(5)).find(loc =>
                loc.id === 2561 && loc.x === stand.stallX && loc.z === stand.stallZ);
            const option = loc?.optionsWithIndex.find(option => /steal/i.test(option.text));
            let gained = false;
            if (loc && option) {
                const beforeItems = new Map(sdk.getInventory().map(item => [item.id, count(item.id)]));
                const steal = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, option.opIndex);
                await sdk.waitForTicks(4);
                for (const id of new Set(sdk.getInventory().map(item => item.id))) {
                    const quantity = count(id) - (beforeItems.get(id) ?? 0);
                    if (quantity > 0) {
                        gained = true;
                        audit('bakery-loot', { source: "East Ardougne baker's stall", id, quantity,
                            x: loc.x, z: loc.z, cakes: count(cakesId) });
                    }
                }
                if (!steal.success) audit('bakery-interaction-retry', { stand, message: steal.message });
            }
            if (gained) dryAttempts = 0;
            else if (++dryAttempts >= 5) {
                audit('bakery-source-rotation', { stand, cakes: count(cakesId), hp: player().hp });
                standIndex = (standIndex + 1) % stands.length;
                dryAttempts = 0;
            }
            if (count(cakesId) < cakeTarget) await sdk.waitForTicks(4);
        }
    }

    const missingItems = [
        ...robes.filter(([id]) => !has(id)).map(([id, count]) => ({ id, name: 'Priest gown', count })),
        ...(fight && !hasWeapon() ? [sword] : []),
        ...(fight && count(cakesId) < cakeTarget ? [{ id: cakesId, name: 'Cake', count: cakeTarget }] : []),
    ];
    if (missingItems.length) {
        questPhase('biohazard-prepare', 'Preparing Biohazard supplies');
        const bank = player().worldX < 2800 ? bankLocations.ardougne : bankLocations.west;
        const room = missingItems.reduce((slots, entry) => slots + entry.count - count(entry.id), 0);
        await prepareQuestStep(ctx, {
            slots: room + Number(!count(coinsId)), keep: keepQuestItems(ctx), bank: [bank.x, bank.z],
            withdraw: [...missingItems, { id: coinsId, name: 'Coins', count: coinTarget }],
        });
    }
    if ((fight && !hasWeapon()) || !hasRobes()) {
        questPhase('biohazard-prepare-gear', 'Getting the sword and priest garments');
        await fund(count(coinsId) < coinTarget);
    }
    await purchaseKit();
    if (fight && count(cakesId) < cakeTarget) {
        questPhase('biohazard-prepare-food', 'Gathering food for Mourner headquarters');
        await resolveItemSupply(ctx, {
            name: 'Biohazard cakes', itemId: cakesId, target: cakeTarget, count: () => count(cakesId),
            sources: [{ id: 'ardougne-bakery-stalls', acquire: acquireCakes }],
        });
    }
    requireState(hasRobes() && (!fight || (worn(sword.id) && count(cakesId) >= cakeTarget)),
        'Biohazard preparation did not provide the quest loadout.');
    audit('ready', { sword: worn(sword.id), robes: hasRobes(), cakes: count(cakesId) });
}
