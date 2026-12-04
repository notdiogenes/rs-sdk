import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSaveData } from '../../sdk/test/utils/save-generator.ts';
import { throwIfExecutionAborted } from '../../sdk/execution-context.ts';
import { runScript } from '../../sdk/runner.ts';
import { journalText, readQuest, talk, travel, walk, waitForQuestJournal } from '../tasks/quests/shared.ts';

// Run from the repository root. For start and verify, load the account's
// local bot.env with Bun and attach a Lite client first.
const [, , mode, account] = process.argv;
const position = { x: 3185, z: 3436, level: 0 };
const skills = { Attack: 25, Strength: 25, Defence: 25, Hitpoints: 28 };
const supplies = [{ id: 426, count: 1 }, { id: 428, count: 1 }, { id: 1891, count: 8 }];
const sword = { id: 1279, count: 1, slot: 3 };
const plagueCityJournal = 7372;
const biohazardJournal = 7352;
const elenaJournal = 165;
const plagueCityComplete = 29;
const logoutButton = 2458;
const coinsId = 995;
const cakesId = 1891;
const coinTarget = 210;
const cakeTarget = 8;

function audit(phase: string, data: object = {}) {
    console.log(JSON.stringify({ phase, account, ...data }));
}

function requireState(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}

requireState(/^(seed|start|verify)$/.test(mode ?? '') && /^[a-z][a-z0-9]{2,11}$/.test(account ?? ''),
    'Usage: bun control/bench/biohazard-preparation.ts seed|start|verify <local-account>');
if (mode === 'seed') {
    const players = 'server/engine/data/players/main';
    mkdirSync(players, { recursive: true });
    const file = join(players, account + '.sav');
    const data = createSaveData({
        position,
        skills,
        bank: [],
        coins: 0,
        varps: { [elenaJournal]: plagueCityComplete },
        inventory: [],
        equipment: [],
    });
    writeFileSync(file, data, { flag: 'wx' });
    audit('seeded', { bankItems: 0, coins: 0, inventory: [], equipment: [], position, skills, completedPrerequisite: 'Plague City' });
} else {
    requireState(process.env.BOT_USERNAME?.toLowerCase() === account && process.env.PASSWORD,
        'The local bot.env must match the named account.');
    requireState(/^(?:localhost|127\.0\.0\.1):8888$/.test(process.env.SERVER ?? '') &&
        /^ws:\/\/(?:localhost|127\.0\.0\.1):7780\/?$/.test(process.env.GATEWAY_URL ?? ''),
        'This preparation script requires the local engine and local gateway.');

    const result = await runScript(async ({ bot, sdk }) => {
        const ctx = { bot, sdk };
        await waitForQuestJournal(ctx, plagueCityJournal, 'available', 12_000);
        await waitForQuestJournal(ctx, biohazardJournal, 'available', 12_000);
        requireState(readQuest(ctx, plagueCityJournal) === 'complete', 'Plague City is not complete.');

        const count = (id: number) => sdk.getInventory().filter(item => item.id === id)
            .reduce((sum, item) => sum + item.count, 0);
        const thieving = () => sdk.getSkill('Thieving')?.baseLevel ?? 0;
        const life = sdk.getState()?.player?.lifeId;

        function player() {
            const current = sdk.getState()?.player;
            requireState(current && !current.isDead && current.lifeId === life, 'The active account died or its state was lost.');
            return current;
        }

        function checkKit() {
            for (const supply of supplies) {
                requireState(count(supply.id) === supply.count,
                    `Expected ${supply.count} of item ${supply.id}, found ${count(supply.id)}.`);
            }
            requireState(sdk.getEquipment().some(item => item.id === sword.id && item.slot === sword.slot),
                'The iron sword is missing from the weapon slot.');
            for (const [skill, minimum] of Object.entries(skills)) {
                requireState((sdk.getSkill(skill)?.baseLevel ?? 0) >= minimum, `Expected at least ${skill} level ${minimum}.`);
            }
        }

        async function verifyBaseline() {
            await sdk.waitForTicks(2);
            requireState(readQuest(ctx, biohazardJournal) === 'not-started', 'Biohazard must be untouched at first login.');
            requireState(!sdk.getInventory().length && !sdk.getEquipment().length,
                'The starting backpack and equipment slots must be empty.');
            await bot.closeInterface();
            await walk(ctx, position.x, position.z, 0);
            for (let attempt = 1; !sdk.getState()?.bank.isOpen; attempt++) {
                const opened = await bot.openBank();
                if (!sdk.getState()?.bank.isOpen) {
                    audit('bank-open-retry', { attempt, message: opened.message });
                    requireState(attempt < 4, opened.message);
                    await sdk.waitForTicks(2);
                }
            }
            await sdk.waitForTicks(2);
            requireState(sdk.getState()?.bank.isOpen, 'The bank closed before the baseline was verified.');
            const bankItems = sdk.getBankItems();
            requireState(bankItems.length === 0, 'The live bank is not empty.');
            requireState((await bot.closeBank()).success, 'Could not close the bank after verifying it.');
            audit('empty-baseline-verified', { bankItems: bankItems.length, backpackItems: sdk.getInventory().length,
                equipmentItems: sdk.getEquipment().length, coins: count(coinsId), biohazard: readQuest(ctx, biohazardJournal),
                plagueCity: readQuest(ctx, plagueCityJournal), thieving: thieving() });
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
                await sdk.waitForTicks(result.reason === 'stunned' ? 9 : 2);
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
            const robes = [[426, 1], [428, 1]] as const;
            while (!count(sword.id)) {
                player();
                await buy(swordShop, [[sword.id, 1]], 'item-purchased');
                if (!count(sword.id)) await sdk.waitForTicks(25);
            }
            while (!sdk.getEquipment().some(item => item.id === sword.id && item.slot === sword.slot)) {
                const weapon = sdk.getInventory().find(item => item.id === sword.id);
                requireState(weapon, 'The purchased iron sword disappeared before equipping.');
                const equipped = await bot.equipItem(weapon);
                if (!equipped.success) audit('equip-retry', { message: equipped.message });
                await sdk.waitForTicks(2);
            }
            while (robes.some(([id]) => !count(id))) {
                player();
                for (const shop of clothesShops) {
                    await buy(shop, robes, 'item-purchased');
                    if (robes.every(([id]) => count(id))) break;
                }
                if (robes.some(([id]) => !count(id))) await sdk.waitForTicks(25);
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
            while (player().hp < 18 && await eatReserve()) { /* Use spare food before leaving the market. */ }
            if (player().hp >= 18) return;

            // Do not wait under attack. At the safe tile, each wait also gives the shop time to restock.
            const escaped = await bot.walkTo(2677, 3320, 2);
            if (!escaped.success) {
                audit('bakery-retreat-retry', { message: escaped.message });
                await sdk.waitForTicks(2);
                return;
            }

            while (player().hp < 18) {
                if (await eatReserve()) continue;
                if (count(coinsId) < 12) {
                    await pickpocketCoins(30, { x: 2621, z: 3293, city: 'East Ardougne' }, 'recovery-coins-earned');
                }
                await buy(adventurer, [[meat, 2]], 'recovery-food-purchased');
                if (await eatReserve()) continue;

                // Restock and regeneration need a clear interface. Revisit the food source on the next pass.
                await sdk.sendCloseModal();
                await sdk.waitForTicks(2);
                if (player().hp >= 18) break;
                audit('waiting-for-health', { source: 'outside the market', hp: player().hp, tick: sdk.getState()?.tick });
                await sdk.waitForTicks(40);
            }
        }

        async function acquireCakes() {
            // Buy healing independently of Ardougne stall and adventurer stock.
            await buy(teaSeller, [[tea, 5]], 'recovery-food-purchased');
            audit('travelling-to-bakery', { destination: 'East Ardougne' });
            // Stock a little healing before theft makes the baker refuse trade.
            await buy(adventurer, [[meat, 2]], 'recovery-food-purchased');
            await buy(baker, [[bread, 2]], 'recovery-food-purchased');
            const stands = [
                { x: 2668, z: 3312, stallX: 2667, stallZ: 3310 },
                { x: 2666, z: 3310, stallX: 2667, stallZ: 3310 },
                { x: 2654, z: 3312, stallX: 2655, stallZ: 3311 },
            ];
            let standIndex = 0;
            let dryAttempts = 0;
            while (count(cakesId) < cakeTarget) {
                if (player().hp <= 12) {
                    await recoverHealth();
                    standIndex = (standIndex + 1) % stands.length;
                    dryAttempts = 0;
                    if (player().hp <= 12) continue;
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

        if (mode === 'start') {
            await verifyBaseline();
            await pickpocketCoins(coinTarget, { x: 3194, z: 3396, city: 'Varrock' }, 'coins-earned');
            await purchaseKit();
            await acquireCakes();
            checkKit();
            await travel(ctx, 2592, 3336, 3);
            await talk(ctx, /^elena$/i, [/^I.ll try to retrieve it for you\.$/i]);
            await sdk.waitForCondition(state => state.questJournal?.[biohazardJournal] === 'in-progress', 8_000);
        }

        requireState(readQuest(ctx, biohazardJournal) === 'in-progress', 'Biohazard is not in progress.');
        const text = await journalText(ctx, biohazardJournal, /^biohazard$/i);
        requireState(/I need to talk to Jerico/i.test(text) && !/I've spoken to Jerico/i.test(text),
            `Unexpected Biohazard journal stage: ${text}`);
        checkKit();
        const state = sdk.getState();
        const finalPlayer = state?.player;
        requireState(finalPlayer && state, 'Player state is unavailable.');
        console.log(JSON.stringify({
            phase: mode === 'verify' ? 'saved-start-verified' : 'stopped-at-start',
            account, tick: state.tick, plagueCity: readQuest(ctx, plagueCityJournal),
            biohazard: readQuest(ctx, biohazardJournal), journal: text,
            position: { x: finalPlayer.worldX, z: finalPlayer.worldZ, level: finalPlayer.level },
            hp: finalPlayer.hp, maxHp: finalPlayer.maxHp,
            skills: Object.fromEntries(Object.keys(skills).map(skill => [skill, sdk.getSkill(skill)?.baseLevel])),
            inventory: state.inventory.map(({ id, count }) => ({ id, count })),
            equipment: state.equipment.map(({ id, count, slot }) => ({ id, count, slot })),
        }));
        const logout = await sdk.sendClickComponent(logoutButton);
        requireState(logout.success, logout.message);
        console.log(JSON.stringify({ phase: 'logout-requested', account }));
    }, { printState: false });
    if (!result.success) process.exitCode = 1;
}
