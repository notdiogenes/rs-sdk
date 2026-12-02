import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { canMeleeQuest, questFood, questSkill, questSpellLoadouts } from './quest-combat';
import { changeFloor, continueDialog, itemNamed, lootFromNpc, questLog, questPhase, travel, type QuestContext } from './shared';

type Tile = readonly [number, number];
type Item = { id: number; name: string };
type Shop = { tile: Tile; npc: RegExp };
const shantay: Shop = { tile: [3304, 3123], npc: /^Shantay$/i };
const generalStores: Shop[] = [
    { tile: [3315, 3180], npc: /^Shop keeper$/i }, { tile: [3211, 3246], npc: /^Shop keeper$/i },
];
const bob: Shop = { tile: [3229, 3203], npc: /^Bob$/i };
const runeShops: Shop[] = [
    { tile: [3253, 3401], npc: /^Aubury$/i }, { tile: [3013, 3259], npc: /^Betty$/i },
];
const farms: Tile[] = [[3230, 3298], [3188, 3278], [2650, 3441]];
const item = (id: number, name: string): Item => ({ id, name });
const gold = item(995, 'Coins');
const hammer = item(2347, 'Hammer');
const bronze = item(2349, 'Bronze bar');
const feather = item(314, 'Feather');
const rawChicken = item(2138, 'Raw chicken');
const skin = item(1823, 'Waterskin(4)');
const emptySkin = item(1831, 'Waterskin(0)');
const pickaxe = item(1265, 'Bronze pickaxe');
const dagger = item(1205, 'Bronze dagger');
export const desertClothes = [item(1833, 'Desert shirt'), item(1835, 'Desert robe'), item(1837, 'Desert boots')];
export const slaveClothes = [item(1844, 'Slave shirt'), item(1845, 'Slave robe'), item(1846, 'Slave boots')];
export const captainFight = { name: 'Mercenary Captain', hitpoints: 80, incomingHit: 8, meleeLevel: 30, minimumFood: 5 };
const weapons = /^(?:bronze|iron|steel|black|mithril|adamant|rune|dragon) (?:dagger|sword|longsword|scimitar|mace|battleaxe)(?:\(p\+*\))?$/i;
const bankItems = /^(?:coins|shantay pass|shantay disclaimer|(?:desert|slave) (?:boots|shirt|robe)|waterskin\(\d\)|(?:bronze|iron|steel|mithril|adamant|rune) pickaxe|metal key|.*cell.*key|.*iron key|.*bedabin.*key|technical plans|prototype.*|.*pineapple|.*barrel.*|hammer|feather|bronze bar|copper ore|tin ore|.* rune|raw chicken)$/i;
const runeItems = new Map([item(554, 'Fire rune'), item(556, 'Air rune'), item(558, 'Mind rune'),
    item(560, 'Death rune'), item(562, 'Chaos rune')].map(entry => [entry.name, entry]));

export function touristSupplies(ctx: QuestContext, leaveDesert: () => Promise<void>) {
    const { sdk, bot } = ctx;
    const inventory = (id: number) => sdk.getInventory().find(entry => entry.id === id);
    const count = (id: number) => sdk.getInventory().reduce((total, entry) => total + (entry.id === id ? entry.count : 0), 0);
    const worn = (id: number) => sdk.getEquipment().some(entry => entry.id === id);
    const holding = (id: number) => count(id) > 0 || worn(id);
    const coins = () => count(gold.id);
    const phase = (key: string, label: string) => questPhase('tourist-trap-' + key, label);
    const food = () => sdk.countInventoryItems(questFood);
    const space = () => 28 - sdk.getInventory().length;
    const bankSeen = new Set<number>();
    const runeSpawns = new Map<number, Tile[]>([[554, [[3304, 3311]]], [556, [[3150, 3247], [2938, 3158]]], [558, [[3206, 3208]]]]);

    async function attempt(name: string, ready: () => boolean, action: () => Promise<unknown>) {
        if (ready()) return true;
        const life = sdk.getState()?.player?.lifeId;
        try {
            await action();
        } catch (error) {
            throwIfExecutionAborted();
            const player = sdk.getState()?.player;
            if (player?.isDead || player?.lifeId !== life) throw error;
            questLog('tourist-supply-setback', { source: name, error: String(error) });
        }
        const obtained = ready();
        questLog('tourist-supply-result', { source: name, obtained });
        return obtained;
    }

    async function bank(supplies: readonly (Item & { count: number })[], slots = 0, foodTarget = 0, weapon = false) {
        const missing = supplies.filter(entry => count(entry.id) < entry.count && !bankSeen.has(entry.id));
        if (!missing.length && space() >= slots && food() >= foodTarget && !weapon) return;
        await leaveDesert();
        const player = sdk.getState()?.player;
        const bankTile: Tile = (player?.worldX ?? 3300) < 3200
            ? [3092, 3243] : (player?.worldZ ?? 3120) >= 3280 ? [3253, 3422]
                : (player?.worldX ?? 3300) < 3240 ? [3092, 3243] : [3309, 3120];
        phase('bank', 'Checking the bank for quest supplies');
        await travel(ctx, ...bankTile, 2);
        if (bankTile[0] === 3309 && !sdk.isBankOpen()) {
            const chest = (await sdk.scanNearbyLocs(8)).find(entry => entry.id === 2693 && entry.x === 3309 && entry.z === 3120);
            if (!chest) throw new Error('Shantay bank chest is unavailable.');
            await bot.interactLoc(chest, 'Open');
            await sdk.waitForCondition(state => state.dialog.isOpen || state.bank.isOpen, 6500);
            if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
            await sdk.waitForCondition(() => sdk.isBankOpen(), 8000);
        } else {
            const opened = await bot.openBank();
            if (!opened.success) throw new Error(opened.message);
        }
        try {
            while (space() < slots) {
                const object = sdk.getInventory().findLast(entry => !(entry.id >= 1823 && entry.id <= 1855)
                    && !bankItems.test(entry.name) && !questFood.test(entry.name) && !weapons.test(entry.name)
                    && !supplies.some(need => need.id === entry.id));
                if (!object) throw new Error('Tourist Trap needs ' + slots + ' free backpack slots before gathering supplies.');
                const before = space();
                await bot.depositItem(object, object.count);
                if (space() <= before) throw new Error('Could not bank ' + object.name);
            }
            for (const need of missing) {
                const stock = sdk.getBankItems().find(entry => entry.id === need.id);
                if (stock) await bot.withdrawItem(stock, Math.min(stock.count, need.count - count(need.id)));
                bankSeen.add(need.id);
            }
            for (const stock of sdk.getBankItems().filter(entry => questFood.test(entry.name))) {
                const quantity = Math.min(foodTarget - food(), stock.count, space());
                if (quantity <= 0) break;
                await bot.withdrawItem(stock, quantity);
            }
            if (weapon && space()) {
                const attack = questSkill(ctx, 'Attack');
                const tiers = new Map([['bronze', 1], ['iron', 1], ['steel', 5], ['black', 10], ['mithril', 20],
                    ['adamant', 30], ['rune', 40], ['dragon', 60]]);
                const rank = (name: string) => tiers.get(name.toLowerCase().split(' ')[0] ?? '') ?? Infinity;
                const best = sdk.getBankItems().filter(entry => weapons.test(entry.name) && rank(entry.name) <= attack)
                    .sort((a, b) => rank(b.name) - rank(a.name))[0];
                if (best) await bot.withdrawItem(best, 1);
            }
        } finally {
            if (sdk.isBankOpen()) await bot.closeBank();
        }
    }

    async function buy(shop: Shop, supply: Item, target: number, reserve = 0, restock = false) {
        if (count(supply.id) >= target || coins() <= reserve) return;
        await leaveDesert();
        await travel(ctx, ...shop.tile, 3);
        phase('shop', 'Checking shop stock for ' + supply.name);
        const opened = await bot.openShop(shop.npc);
        if (!opened.success) throw new Error(opened.message);
        try {
            for (let poll = 0; poll < (restock ? 14 : 4) && count(supply.id) < target; poll++) {
                const stock = sdk.getState()?.shop.shopItems.find(entry => entry.id === supply.id);
                if (!stock) return;
                if (!stock.count) {
                    if (!restock) return;
                    phase('restock', 'Waiting for ' + supply.name + ' to restock');
                    await sdk.waitForTicks(20);
                    continue;
                }
                const price = Math.max(1, stock.buyPrice || stock.baseCost * 3);
                const amount = Math.min(stock.count, target - count(supply.id), Math.floor((coins() - reserve) / price), 10);
                if (amount <= 0) return;
                const before = count(supply.id);
                await bot.buyFromShop(stock, amount);
                if (count(supply.id) <= before) return;
            }
        } finally {
            await bot.closeShop();
        }
    }

    async function earnCoins(target: number) {
        const ready = () => coins() >= target;
        if (ready()) return;
        await leaveDesert();
        phase('coins', 'Earning coins for Tourist Trap');
        const settlers: { tile: Tile; npc: RegExp }[] = [
            { tile: [3223, 3218], npc: /^(?:Man|Woman)$/i }, { tile: [3229, 3239], npc: /^(?:Man|Woman)$/i },
        ];
        if (questSkill(ctx, 'Thieving') >= 40) settlers.unshift({ tile: [3269, 3167], npc: /^Guard$/i });
        for (const site of settlers) {
            if (await attempt('pickpocket at ' + site.tile.join(', '), ready, async () => {
                await travel(ctx, ...site.tile, 3);
                const budget = Math.ceil((target - coins()) / 3) * 5 + 20;
                let absent = 0;
                for (let n = 0; n < budget && !ready(); n++) {
                    const player = sdk.getState()?.player;
                    if (!player || player.isDead) throw new Error('Lost player while pickpocketing');
                    if (player.hp <= Math.max(4, Math.floor(player.maxHp / 3))) {
                        const meal = sdk.findInventoryItem(questFood);
                        if (meal) await bot.eatFood(meal);
                        else if (await sdk.waitForCondition(s => (s.player?.hp ?? 0) >= 7, 65_000).catch(() => null) === null) break;
                    }
                    const targetNpc = sdk.getNearbyNpcs().filter(npc => site.npc.test(npc.name) && npc.reachable !== false
                        && npc.optionsWithIndex.some(option => /pickpocket/i.test(option.text)))
                        .sort((a, b) => a.distance - b.distance)[0];
                    if (!targetNpc) {
                        if (++absent === 8) break;
                        await sdk.waitForTicks(3);
                        continue;
                    }
                    absent = 0;
                    await bot.pickpocketNpc(targetNpc);
                    await sdk.waitForTicks(2);
                }
            })) return;
        }
        if (await attempt('goblin coin drops', ready, () => lootFromNpc(ctx, /^Coins$/i, /^Goblin$/i, 3251, 3226, target))) return;
        throw new Error('Need ' + target + ' coins after pickpocketing and collecting drops. Carrying ' + coins() + '.');
    }

    async function funded(supply: Item, target: number, budget: number, shops: readonly Shop[] = [shantay]) {
        const ready = () => count(supply.id) >= target;
        for (const shop of shops) {
            if (await attempt('purchase ' + supply.name, ready, () => buy(shop, supply, target))) return;
        }
        if (!ready()) await earnCoins(budget * (target - count(supply.id)) + 15);
        for (const shop of shops) {
            if (await attempt('funded purchase or restock of ' + supply.name, ready, () => buy(shop, supply, target, 0, true))) return;
        }
        throw new Error('Could not obtain ' + target + ' × ' + supply.name);
    }

    async function ground(supply: Item, tiles: readonly Tile[], polls = 26, quantity = 1) {
        const ready = () => quantity === 1 ? holding(supply.id) : count(supply.id) >= quantity;
        for (const [x, z] of tiles) {
            if (await attempt(supply.name + ' ground spawn at ' + x + ', ' + z, ready, async () => {
                const underground = (sdk.getState()?.player?.worldZ ?? 0) >= 9408;
                if (underground || (sdk.getState()?.player?.level ?? 0) > 0) {
                    const walk = await bot.walkTo(x, z, 2);
                    if (!walk.success) throw new Error(walk.message);
                } else {
                    await travel(ctx, x, z, 2);
                }
                for (let n = 0; n < polls && !ready(); n++) {
                    const found = (await sdk.scanGroundItems(9)).find(entry => entry.id === supply.id
                        && entry.x === x && entry.z === z && entry.reachable !== false);
                    if (found) await bot.pickupItem(found);
                    if (!ready()) await sdk.waitForTicks(5);
                }
            })) return;
        }
    }

    async function getPickaxe(jail = false) {
        const usable = () => holding(pickaxe.id) || [1267, 1269, 1273, 1271, 1275].some((id, i) =>
            holding(id) && questSkill(ctx, 'Mining') >= ([1, 6, 21, 31, 41][i] ?? Infinity));
        if (usable()) return;
        if (jail) {
            await ground(pickaxe, [[3288, 9442], [3288, 9431]]);
        } else {
            await ground(pickaxe, [[2963, 3216], [3081, 3429], [3009, 3342]], 22);
            if (!usable()) await funded(pickaxe, 1, 10, [bob]);
        }
        if (!usable()) throw new Error('No usable pickaxe after checking the available sources.');
    }

    async function makeBronze() {
        await getPickaxe();
        await leaveDesert();
        const deposits = [
            { ore: 436, rockIds: [2090, 2091], sites: [[3298, 3316], [3285, 3365], [2978, 3246]] },
            { ore: 438, rockIds: [2094, 2095], sites: [[3285, 3365], [3174, 3365], [2984, 3237]] },
        ] as const;
        for (const { ore, rockIds, sites } of deposits) {
            const ready = () => count(ore) > 0;
            const origin = sdk.getState()?.player;
            const distance = ([x, z]: Tile) => Math.max(Math.abs(x - (origin?.worldX ?? x)), Math.abs(z - (origin?.worldZ ?? z)));
            for (const tile of [...sites].sort((a, b) => distance(a) - distance(b))) {
                if (await attempt('mine ore ' + ore + ' at ' + tile.join(', '), ready, async () => {
                    phase('mine-bronze-ore', 'Mining copper and tin for a bronze bar');
                    await travel(ctx, tile[0], tile[1], 4);
                    const tried = new Map<string, number>();
                    const key = (rock: { x: number; z: number }) => rock.x + ',' + rock.z;
                    for (let poll = 0; poll < 14 && !ready(); poll++) {
                        const rock = (await sdk.scanNearbyLocs(15)).filter(entry => rockIds.some(id => id === entry.id)
                            && entry.reachable !== false).sort((a, b) =>
                            (tried.get(key(a)) ?? -1) - (tried.get(key(b)) ?? -1) || a.distance - b.distance)[0];
                        if (rock) {
                            tried.set(key(rock), poll);
                            await bot.mineRock(rock, { timeout: 8000 });
                        }
                        if (!ready()) await sdk.waitForTicks(4);
                    }
                })) break;
            }
            if (!ready()) throw new Error('Could not mine ore ' + ore);
        }
        const origin = sdk.getState()?.player;
        const distance = ([x, z]: Tile) => Math.max(Math.abs(x - (origin?.worldX ?? x)), Math.abs(z - (origin?.worldZ ?? z)));
        const furnaces: Tile[] = [[3272, 3185], [3226, 3255], [2975, 3368]];
        for (const tile of furnaces.sort((a, b) => distance(a) - distance(b))) {
            if (await attempt('smelt bronze at ' + tile.join(', '), () => count(bronze.id) > 0, async () => {
                await travel(ctx, tile[0], tile[1], 2);
                const furnace = (await sdk.scanNearbyLocs(8)).find(entry => entry.x === tile[0] && entry.z === tile[1] && /^Furnace$/i.test(entry.name));
                const copper = inventory(436);
                if (!furnace || !copper) return;
                await bot.useItemOnLoc(copper, furnace);
                await sdk.waitForCondition(() => count(bronze.id) > 0, 8000);
            })) return;
        }
    }

    async function feathers(target: number) {
        const ready = () => count(feather.id) >= target;
        if (await attempt('Shantay feathers', ready, () => buy(shantay, feather, target))) return;
        for (const tile of farms) {
            if (await attempt('chicken feathers at ' + tile.join(', '), ready, () => lootFromNpc(ctx, /^Feather$/i, /^Chicken$/i, ...tile, target))) return;
        }
        await funded(feather, target, 3, [shantay, { tile: [3013, 3225], npc: /^Gerrant$/i }]);
    }

    async function getHammer() {
        const ready = () => holding(hammer.id);
        for (const shop of [shantay, ...generalStores]) {
            if (await attempt('hammer shop', ready, () => buy(shop, hammer, 1))) return;
        }
        await ground(hammer, questSkill(ctx, 'Crafting') >= 40 && worn(1757) ? [[2934, 3286], [2684, 3318]] : [[2684, 3318]], 23);
        if (ready()) return;
        for (const [npc, x, z] of [[/^Imp$/i, 3217, 3226], [/^Imp$/i, 3299, 3273], [/^Dwarf$/i, 3019, 3333]] as const) {
            if (await attempt('hammer from ' + npc.source, ready, () => lootFromNpc(ctx, /^Hammer$/i, npc, x, z))) return;
        }
        await funded(hammer, 1, 3, [...generalStores, shantay]);
    }

    async function refillSkins(target: number) {
        const jug = item(1935, 'Jug');
        const ready = () => count(skin.id) >= target;
        if (!sdk.getInventory().some(entry => [1831, 1829, 1827, 1825].includes(entry.id))) return;
        if (!inventory(jug.id) && !inventory(1937)) {
            await attempt('jug spawn', () => holding(jug.id), () => ground(jug, [[3212, 3212], [3272, 3409]], 4));
            await buy(shantay, item(1937, 'Jug of water'), 1);
        }
        if (!inventory(jug.id) && !inventory(1937)) return;
        await travel(ctx, 3221, 3226, 2);
        for (let n = 0; n < target * 5 && !ready(); n++) {
            const empty = sdk.getInventory().find(entry => [1831, 1829, 1827, 1825].includes(entry.id));
            if (!empty) return;
            if (!inventory(1937)) {
                const fountain = (await sdk.scanNearbyLocs(8)).find(entry => entry.id === 879 && entry.x === 3221 && entry.z === 3226);
                if (!fountain) return;
                await bot.useItemOnLoc(itemNamed(jug.name), fountain);
                await sdk.waitForCondition(() => !!inventory(1937), 5000);
            }
            const water = inventory(1937);
            if (!water) return;
            const before = count(empty.id);
            await sdk.sendUseItemOnItem(empty.slot, water.slot);
            await sdk.waitForCondition(() => count(empty.id) < before, 5000);
        }
    }

    async function getFood(target: number) {
        if (food() >= target) return;
        for (let batch = 0; batch < 3 && food() < target; batch++) {
            for (const farm of farms) {
                const rawTarget = Math.min(10, target - food() + 2, space() + count(rawChicken.id));
                if (await attempt('raw chicken at ' + farm.join(', '), () => count(rawChicken.id) >= rawTarget,
                    () => lootFromNpc(ctx, /^Raw chicken$/i, /^Chicken$/i, ...farm, rawTarget))) break;
            }
            for (const tile of [[3230, 3196], [3209, 3216], [3211, 3214]] as const) {
                if (await attempt('cook chicken at ' + tile.join(', '), () => food() >= target || !count(rawChicken.id), async () => {
                    // With no raw chicken, leave this source for the next batch or shop.
                    await travel(ctx, tile[0], tile[1], 2);
                    const range = (await sdk.scanNearbyLocs(9)).filter(entry => /^Range$/i.test(entry.name)
                        && entry.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
                    if (!range) return;
                    for (let n = 0; n < 14 && count(rawChicken.id) && food() < target; n++) {
                        const before = count(rawChicken.id);
                        await bot.useItemOnLoc(itemNamed(rawChicken.name), range);
                        const dialog = sdk.getDialog();
                        if (dialog?.options.some(option => /^Cook All$/i.test(option.text))) await sdk.clickDialogByText(/^Cook All$/i);
                        await sdk.waitForCondition(() => count(rawChicken.id) < before, 9000);
                        const burnt = inventory(2144);
                        if (burnt) await bot.dropItem(burnt, 1);
                    }
                })) break;
            }
        }
        if (food() < target) {
            const cake = item(1891, 'Cake');
            await funded(cake, count(cake.id) + target - food(), 100, [{ tile: [2669, 3310], npc: /^Baker$/i }]);
        }
    }

    async function getWeapon() {
        const wornWeapon = () => sdk.getEquipment().some(entry => weapons.test(entry.name));
        const equip = async () => {
            for (const entry of sdk.getInventory().filter(object => weapons.test(object.name))) {
                if ((await bot.equipItem(entry)).success && wornWeapon()) break;
            }
        };
        await equip();
        if (wornWeapon()) return;
        const sword = item(1277, 'Bronze sword');
        const swordShop = { tile: [3288, 3189] as Tile, npc: /^Zeke$/i };
        await attempt('Zeke’s sword shop', () => holding(sword.id), () => buy(swordShop, sword, 1));
        if (!holding(sword.id)) {
            await attempt('Lumbridge Castle bronze dagger', () => holding(dagger.id), async () => {
                await travel(ctx, 3206, 3209, 3);
                await changeFloor(ctx, 'up', 3206, 3209, 10);
                try {
                    await ground(dagger, [[3213, 3216]], 24);
                } finally {
                    await changeFloor(ctx, 'down', 3206, 3209, 10);
                }
            });
        }
        if (!holding(sword.id) && !holding(dagger.id)) {
            await attempt('smith a bronze sword', () => holding(sword.id), async () => {
                if (!count(bronze.id)) await makeBronze();
                if (!count(bronze.id)) return;
                await getHammer();
                await travel(ctx, 3187, 3424, 3);
                await bot.smithAtAnvil('bronze sword', { barPattern: /^Bronze bar$/i });
            });
        }
        await equip();
        if (!wornWeapon()) {
            await funded(sword, 1, 30, [swordShop]);
            await equip();
        }
        if (!wornWeapon()) throw new Error('Could not equip a melee weapon for the Mercenary Captain.');
    }

    async function getRunes() {
        for (const loadout of questSpellLoadouts(ctx, captainFight.hitpoints).slice().reverse()) {
            const runes = loadout.map(entry => ({ ...runeItems.get(entry.name)!, count: entry.count }));
            await bank(runes);
            for (const entry of runes) {
                const ready = () => count(entry.id) >= entry.count;
                for (const shop of runeShops) {
                    if (await attempt('buy ' + entry.name, ready, () => buy(shop, entry, entry.count))) break;
                }
                if (!ready() && runeSpawns.has(entry.id)) {
                    await leaveDesert();
                    await ground(entry, runeSpawns.get(entry.id) ?? [], 4, entry.count);
                }
                if (!ready() && [554, 556, 558].includes(entry.id)) {
                    await attempt('runes dropped by low-level wizards', ready,
                        () => lootFromNpc(ctx, itemNamed(entry.name), /^(?:Wizard|Dark wizard)$/i, 3113, 3163, entry.count));
                }
                if (!ready() && !await attempt('fund ' + entry.name, ready, () => funded(entry, entry.count, 12, runeShops))) break;
            }
            if (runes.every(entry => count(entry.id) >= entry.count)) return;
        }
        throw new Error('Could not gather a complete rune loadout for Tourist Trap.');
    }

    async function combat() {
        const melee = canMeleeQuest(ctx, captainFight);
        const player = sdk.getState()?.player;
        if (!player || player.maxHp <= captainFight.incomingHit * 2 + 2) throw new Error('Tourist Trap needs more than 18 maximum Hitpoints.');
        if (!melee && !questSpellLoadouts(ctx, captainFight.hitpoints).length) {
            throw new Error('Tourist Trap needs Attack and Strength 30 or Magic 13 for the Mercenary Captain.');
        }
        const defence = questSkill(ctx, 'Defence');
        const meals = captainFight.minimumFood + (defence < 35 ? 4 : defence < 60 ? 2 : 0);
        const stocked = [{ ...gold, count: 250 }];
        await attempt('banked combat supplies', () => food() >= meals && space() >= 3, () => bank(stocked,
            Math.min(16, Math.max(5, meals - food() + 3)), meals, melee));
        await getFood(meals);
        if (melee && await attempt('obtain and equip melee weapon', () => sdk.getEquipment().some(entry => weapons.test(entry.name)), getWeapon)) return false;
        await getRunes();
        return true;
    }

    async function kit(outfit: boolean, materials: boolean) {
        const requested = [
            ...(outfit ? desertClothes.filter(entry => !worn(entry.id)).map(entry => ({ ...entry, count: 1 })) : []),
            ...(materials ? [{ ...hammer, count: 1 }, { ...bronze, count: 1 }, { ...feather, count: 10 }] : []),
            { ...gold, count: 250 }, { ...skin, count: 2 }, { ...emptySkin, count: 2 }, { ...pickaxe, count: 1 },
        ];
        const ready = () => space() >= 4 && (!outfit || desertClothes.every(entry => holding(entry.id)))
            && (!materials || count(hammer.id) > 0 && count(bronze.id) > 0 && count(feather.id) >= 10)
            && count(skin.id) >= 2;
        await attempt('banked desert supplies', ready, () => bank(requested, outfit ? 12 : 8));
        if (outfit) {
            for (const supply of desertClothes) {
                if (!worn(supply.id)) await funded(supply, 1, 50);
            }
        }
        if (materials) {
            await getHammer();
            if (!await attempt('Shantay bronze bar', () => holding(bronze.id), () => buy(shantay, bronze, 1))) {
                if (!await attempt('mine and smelt bronze', () => holding(bronze.id), makeBronze)
                    && !await attempt('dwarf bronze bar drop', () => holding(bronze.id),
                        () => lootFromNpc(ctx, /^Bronze bar$/i, /^Dwarf$/i, 2999, 3449))) {
                    await funded(bronze, 1, 10);
                }
            }
            await feathers(10);
        }
        if (count(skin.id) < 2) {
            await attempt('refill existing waterskins', () => count(skin.id) >= 2, () => refillSkins(2));
            if (count(skin.id) < 2 && coins() >= 30) await attempt('Shantay full waterskins', () => count(skin.id) >= 2,
                () => buy(shantay, skin, 2, 5));
            if (count(skin.id) < 2) {
                await attempt('buy and refill empty waterskins', () => count(skin.id) >= 2, async () => {
                    const missing = 2 - count(skin.id);
                    await funded(emptySkin, missing, 20);
                    await refillSkins(2);
                });
            }
            if (count(skin.id) < 2) await funded(skin, 2, 36);
        }
        questLog('tourist-desert-kit-ready', { supplies: requested.map(entry =>
            ({ id: entry.id, count: count(entry.id), worn: worn(entry.id) })) });
    }

    async function restore(...items: Item[]) {
        await attempt('banked quest items', () => items.every(entry => holding(entry.id)),
            () => bank(items.filter(entry => !worn(entry.id)).map(entry => ({ ...entry, count: 1 }))));
    }

    async function pass() {
        const entrance = item(1854, 'Shantay pass');
        if (holding(entrance.id)) return;
        await attempt('banked Shantay pass', () => holding(entrance.id), () => bank([{ ...entrance, count: 1 }, { ...gold, count: 20 }]));
        await funded(entrance, 1, 5);
    }

    return { attempt, bank, combat, count, earnCoins, feathers, getPickaxe, holding, inventory, kit, pass, restore, worn };
}
