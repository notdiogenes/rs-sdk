import { pocketCooldown } from '../pickpocket-timing';
import { carriedMiningPickaxe, createSupplyResolver } from '../supply-requirements';
import { resolveItemSupply, type ItemSupplySource } from '../supply-sources';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { canMeleeQuest, questFood, questSkill, questSpellLoadouts } from './quest-combat';
import { changeFloor, continueDialog, itemNamed, lootFromNpc, questLog, questPhase, travel, type QuestBankVisit, type QuestContext } from './shared';

type Tile = readonly [number, number];
type Item = { id: number; name: string };
type Shop = { tile: Tile; npc: RegExp };
const shantay: Shop = { tile: [3304, 3123], npc: /^Shantay$/i };
const generalStores: Shop[] = [
    { tile: [3315, 3180], npc: /^Shop keeper$/i }, { tile: [3211, 3246], npc: /^Shop keeper$/i },
];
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

    function supplySource(id: string, acquire: ItemSupplySource['acquire'], unavailable?: ItemSupplySource['unavailable']): ItemSupplySource {
        return {
            id, acquire, unavailable,
            recover(error) {
                if (!(error instanceof Error)) return false;
                questLog('tourist-supply-setback', { source: id, error: error.message });
                return true;
            },
        };
    }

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

    async function bank(supplies: readonly (Item & { count: number })[], slots = 0, foodTarget = 0, weapon = false, any = false, visit?: QuestBankVisit) {
        const missing = supplies.filter(entry => count(entry.id) < entry.count && (!bankSeen.has(entry.id) || !!visit?.selectWithdrawals));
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
            for (const need of visit?.selectWithdrawals?.(sdk.getBankItems()) ?? missing) {
                if (need.id === undefined) continue;
                const stock = sdk.getBankItems().find(entry => entry.id === need.id);
                if (stock) await bot.withdrawItem(stock, Math.min(stock.count, need.count - count(need.id)), { asNote: false });
                if (!stock || count(need.id) >= need.count) bankSeen.add(need.id);
                if (any && count(need.id) >= need.count) break;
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
            const remainingStock = sdk.getBankItems();
            for (const entry of remainingStock) if (entry.count > 0) bankSeen.delete(entry.id);
            observeBank(remainingStock);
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
        const supplied = await resolveItemSupply(ctx, {
            name: 'Tourist Trap coins', itemId: gold.id, target, count: coins,
            sources: [
                ...settlers.map(site => supplySource(`pickpocket-${site.tile.join('-')}`, async () => {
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
                        const result = await bot.pickpocketNpc(targetNpc);
                        await sdk.waitForTicks(pocketCooldown(result, targetNpc.name, sdk.getState()!.tick) || 1);
                    }
                })),
                supplySource('goblin-coin-drops', () => lootFromNpc(ctx, /^Coins$/i, /^Goblin$/i, 3251, 3226, target)),
            ],
        });
        if (supplied.shortage) throw new Error('Need ' + target + ' coins after pickpocketing and collecting drops. Carrying ' + coins() + '.');
    }

    async function funded(supply: Item, target: number, budget: number, shops: readonly Shop[] = [shantay]) {
        const goal = { name: supply.name, itemId: supply.id, target, count: () => count(supply.id) };
        const current = await resolveItemSupply(ctx, {
            ...goal, sources: shops.map(shop => supplySource(`shop-${shop.tile.join('-')}`, () => buy(shop, supply, target))),
        });
        if (!current.shortage) return;
        await earnCoins(budget * current.shortage + 15);
        const fundedSupply = await resolveItemSupply(ctx, {
            ...goal, sources: shops.map(shop => supplySource(`funded-shop-${shop.tile.join('-')}`, () => buy(shop, supply, target, 0, true))),
        });
        if (fundedSupply.shortage) throw new Error('Could not obtain ' + target + ' × ' + supply.name);
    }

    async function ground(supply: Item, tiles: readonly Tile[], polls = 26, quantity = 1) {
        const carried = () => quantity === 1 ? Number(holding(supply.id)) : count(supply.id);
        await resolveItemSupply(ctx, {
            name: supply.name, itemId: supply.id, target: quantity, count: carried,
            sources: tiles.map(([x, z]) => supplySource(`ground-${x}-${z}`, async () => {
                const underground = (sdk.getState()?.player?.worldZ ?? 0) >= 9408;
                if (underground || (sdk.getState()?.player?.level ?? 0) > 0) {
                    const walk = await bot.walkTo(x, z, 2);
                    if (!walk.success) throw new Error(walk.message);
                } else {
                    await travel(ctx, x, z, 2);
                }
                for (let n = 0; n < polls && carried() < quantity; n++) {
                    const found = (await sdk.scanGroundItems(9)).find(entry => entry.id === supply.id
                        && entry.x === x && entry.z === z && entry.reachable !== false);
                    if (found) await bot.pickupItem(found);
                    if (carried() < quantity) await sdk.waitForTicks(5);
                }
            })),
        });
    }

    const { ensureBronzeBar, ensureMiningPickaxe, observeBank } = createSupplyResolver(ctx, {
        withdraw: (items, slots, any, visit) => bank(items, slots, 0, false, any, visit),
        beforeTravel: leaveDesert,
    });

    async function getPickaxe(jail = false) {
        if (!jail) {
            await ensureMiningPickaxe();
            return;
        }
        const usable = () => {
            const state = sdk.getState();
            return state && carriedMiningPickaxe(state);
        };
        if (usable()) return;
        await ground(pickaxe, [[3288, 9442], [3288, 9431]]);
        if (!usable()) throw new Error('No usable pickaxe after checking the jail spawns.');
    }

    async function feathers(target: number) {
        await resolveItemSupply(ctx, {
            name: feather.name, itemId: feather.id, target, count: () => count(feather.id),
            sources: [
                supplySource('shantay-feathers', () => buy(shantay, feather, target)),
                ...farms.map(tile => supplySource(`chicken-feathers-${tile.join('-')}`,
                    () => lootFromNpc(ctx, /^Feather$/i, /^Chicken$/i, ...tile, target))),
                { id: 'funded-feather-purchase', acquire: () => funded(feather, target, 3, [shantay, { tile: [3013, 3225], npc: /^Gerrant$/i }]) },
            ],
        });
    }

    async function getHammer() {
        const drops = [[/^Imp$/i, 3217, 3226], [/^Imp$/i, 3299, 3273], [/^Dwarf$/i, 3019, 3333]] as const;
        await resolveItemSupply(ctx, {
            name: hammer.name, itemId: hammer.id, count: () => Number(holding(hammer.id)),
            sources: [
                ...[shantay, ...generalStores].map(shop =>
                    supplySource(`hammer-shop-${shop.tile.join('-')}`, () => buy(shop, hammer, 1))),
                { id: 'hammer-ground-spawns', acquire: () => ground(hammer,
                    questSkill(ctx, 'Crafting') >= 40 && worn(1757) ? [[2934, 3286], [2684, 3318]] : [[2684, 3318]], 23) },
                ...drops.map(([npc, x, z]) => supplySource(`hammer-drop-${x}-${z}`,
                    () => lootFromNpc(ctx, /^Hammer$/i, npc, x, z))),
                { id: 'funded-hammer-purchase', acquire: () => funded(hammer, 1, 3, [...generalStores, shantay]) },
            ],
        });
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

    async function cookChickenMeals(target: number) {
        for (let batch = 0; batch < 3 && food() < target; batch++) {
            const rawTarget = Math.min(10, target - food() + 2, space() + count(rawChicken.id));
            if (rawTarget > 0) await resolveItemSupply(ctx, {
                name: rawChicken.name, itemId: rawChicken.id, target: rawTarget, count: () => count(rawChicken.id),
                sources: farms.map(farm => supplySource(`raw-chicken-${farm.join('-')}`,
                    () => lootFromNpc(ctx, /^Raw chicken$/i, /^Chicken$/i, ...farm, rawTarget))),
            });
            const ranges = [[3230, 3196], [3209, 3216], [3211, 3214]] as const;
            await resolveItemSupply(ctx, {
                name: 'Tourist Trap cooked meals', target, count: food,
                sources: ranges.map(tile => supplySource(`cook-chicken-${tile.join('-')}`, async () => {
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
                }, () => count(rawChicken.id) ? undefined : 'No raw chicken to cook')),
            });
        }
    }

    async function getFood(target: number) {
        const cake = item(1891, 'Cake');
        await resolveItemSupply(ctx, {
            name: 'Tourist Trap combat food', target, count: food,
            sources: [
                { id: 'cook-chicken-meals', acquire: () => cookChickenMeals(target) },
                { id: 'buy-baker-cakes', acquire: missing => funded(cake, count(cake.id) + missing, 100,
                    [{ tile: [2669, 3310], npc: /^Baker$/i }]) },
            ],
        });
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
        await resolveItemSupply(ctx, {
            name: 'Tourist Trap melee weapon', count: () => Number(holding(sword.id) || holding(dagger.id)),
            sources: [
                supplySource('zeke-bronze-sword', () => buy(swordShop, sword, 1)),
                supplySource('lumbridge-castle-bronze-dagger', async () => {
                    await travel(ctx, 3206, 3209, 3);
                    await changeFloor(ctx, 'up', 3206, 3209, 10);
                    try {
                        await ground(dagger, [[3213, 3216]], 24);
                    } finally {
                        await changeFloor(ctx, 'down', 3206, 3209, 10);
                    }
                }),
                supplySource('smith-bronze-sword', async () => {
                    await ensureBronzeBar();
                    await getHammer();
                    await travel(ctx, 3187, 3424, 3);
                    await bot.smithAtAnvil('bronze sword', { barPattern: /^Bronze bar$/i });
                }),
            ],
        });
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
                const spawns = runeSpawns.get(entry.id);
                const sources = runeShops.map(shop => supplySource(`rune-shop-${shop.tile.join('-')}`,
                    () => buy(shop, entry, entry.count)));
                if (spawns) sources.push({ id: 'rune-spawns', acquire: async () => {
                    await leaveDesert();
                    await ground(entry, spawns, 4, entry.count);
                } });
                if ([554, 556, 558].includes(entry.id)) sources.push(supplySource('low-level-wizard-drops',
                    () => lootFromNpc(ctx, itemNamed(entry.name), /^(?:Wizard|Dark wizard)$/i, 3113, 3163, entry.count)));
                sources.push(supplySource('funded-rune-shops', () => funded(entry, entry.count, 12, runeShops)));
                const result = await resolveItemSupply(ctx, {
                    name: entry.name, itemId: entry.id, target: entry.count, count: () => count(entry.id), sources,
                });
                if (result.shortage) break;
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
        // Withdraw spare bars on a resupply trip when stock and space allow.
        // A prior withdrawal is no evidence that the bank is now empty.
        if (materials && !count(bronze.id)) bankSeen.delete(bronze.id);
        const requested = [
            ...(outfit ? desertClothes.filter(entry => !worn(entry.id)).map(entry => ({ ...entry, count: 1 })) : []),
            ...(materials ? [{ ...hammer, count: 1 }, { ...bronze, count: 3 }, { ...feather, count: 10 }] : []),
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
            await ensureBronzeBar();
            await feathers(10);
        }
        await resolveItemSupply(ctx, {
            name: skin.name, itemId: skin.id, target: 2, count: () => count(skin.id),
            sources: [
                supplySource('refill-existing-waterskins', () => refillSkins(2)),
                supplySource('shantay-full-waterskins', () => buy(shantay, skin, 2, 5),
                    () => coins() >= 30 ? undefined : 'Requires at least 30 coins'),
                supplySource('buy-and-refill-empty-waterskins', async missing => {
                    await funded(emptySkin, missing, 20);
                    await refillSkins(2);
                }),
                { id: 'funded-full-waterskins', acquire: () => funded(skin, 2, 36) },
            ],
        });
        questLog('tourist-desert-kit-ready', { supplies: requested.map(entry =>
            ({ id: entry.id, count: count(entry.id), worn: worn(entry.id) })) });
    }

    async function restore(...items: Item[]) {
        await resolveItemSupply(ctx, {
            name: 'Tourist Trap banked quest items', target: items.length,
            count: () => items.filter(entry => holding(entry.id)).length,
            sources: [supplySource('bank', () => bank(items.filter(entry => !worn(entry.id)).map(entry => ({ ...entry, count: 1 }))))],
        });
    }

    async function pass() {
        const entrance = item(1854, 'Shantay pass');
        await resolveItemSupply(ctx, {
            name: entrance.name, itemId: entrance.id, count: () => Number(holding(entrance.id)),
            sources: [
                supplySource('bank', () => bank([{ ...entrance, count: 1 }, { ...gold, count: 20 }])),
                { id: 'funded-shantay-pass', acquire: () => funded(entrance, 1, 5) },
            ],
        });
    }

    return { attempt, bank, combat, count, earnCoins, feathers, getPickaxe, holding, inventory, kit, pass, restore, worn };
}
