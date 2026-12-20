import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState } from '../../sdk/types';
import { nextRequirement, type RequirementSource } from '../requirements';
import { breadMerchants } from './bread-merchants';
import { CoinReturnError, ensureCoins, inRogueArea } from './coin-supply';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood } from './quests/quest-combat';
import { continueDialog, prepareQuestStep, questPhase, travel,
    type QuestContext, type QuestStepSupplies } from './quests/shared';
import { buyShopSupply, ShopSupplyError } from './shop-supply';
import { eligibleMiningPickaxes, miningPickaxes } from './supply-requirements';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

type Pick = typeof miningPickaxes[number];
type ToolId = Pick['id'];
type Tile = readonly [number, number];
type Goal = 'pickaxe' | number;
type Source = RequirementSource<Goal, () => Promise<void>> & {
    itemId: number; blocked?: () => string | undefined; minePath?: Passage;
};
export type PickaxeOptions = {
    /** Restrict to one material only when it is actually required or isolating a source. */
    itemId?: ToolId;
    unavailable?: ReadonlyMap<string, string>;
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
    bank?: QuestStepSupplies['bank'];
    keep?: RegExp;
    observeBank?: QuestStepSupplies['observeBank'];
    beforeBank?: QuestStepSupplies['beforeBank'];
    /** A caller may opt into opening this exact, already-held clue casket. */
    trailCasketId?: number;
    fund?: (target: number) => Promise<void>;
};

// skill_mining/configs/pickaxes.obj and macro events/configs/antimacro.obj.
// The smith charges the broken item's value. The adamant and mithril IDs are not in tier order.
const parts = {
    1265: { head: 480, broken: 468, fee: 0 }, 1267: { head: 482, broken: 470, fee: 0 },
    1269: { head: 484, broken: 472, fee: 17 }, 1273: { head: 486, broken: 474, fee: 43 },
    1271: { head: 488, broken: 476, fee: 107 }, 1275: { head: 490, broken: 478, fee: 1100 },
} as const;
const handle = 466, coins = 995;
export const nurmof = { id: 'nurmof', npc: /^Nurmof$/i, tile: [2998, 9844] } as const;
type Shop = { id: string; npc: RegExp; tile: Tile; eligible?: (ctx: QuestContext) => boolean };
const stores: Shop[] = [
    { id: 'arhein', npc: /^Arhein$/i, tile: [2803, 3430] },
    { id: 'drogo', npc: /^Drogo dwarf$/i, tile: [3036, 9846] },
    { id: 'aemad', npc: /^Aemad$/i, tile: [2613, 3294] },
    { id: 'kortan', npc: /^Kortan$/i, tile: [2615, 3292] },
    { id: 'khazard', npc: /^Shop keeper$/i, tile: [2641, 3171] },
    { id: 'bolkoy', npc: /^Bolkoy$/i, tile: [2527, 3161] },
    ...breadMerchants.filter(m => ['chadwell', 'jiminua', 'obli'].includes(m.id)),
    // Do not enter the Wilderness to find a tool. Only trade when already beside the keeper.
    { id: 'taxfree', npc: /^Noterazzo$/i, tile: [3025, 3701], eligible: ({ sdk }) =>
        !!sdk.getState()?.nearbyNpcs.some(n => n.id === 597 && n.reachable === true && n.distance <= 4) },
];
const spawns: Partial<Record<ToolId, Tile[]>> = {
    1265: [[2963, 3216], [3081, 3429], [3009, 3342], [3229, 3215], [3229, 3223]],
    1267: [[2672, 3728], [3348, 9754], [3349, 9753], [3351, 9752], [3348, 9818], [3349, 9817], [3350, 9816]],
};
// quest_hauntedmine/scripts/hauntedmine_locs.rs2. Ladders preserve the player's
// offset within a map square. Cart tunnels use fixed arrivals. Each side is
// [loc ID, loc X, common Z, standing X] with the opposite side as the landing.
type MineSide = readonly [number, number, number, number];
type Crossing = readonly [MineSide, MineSide];
type Passage = readonly Crossing[];
const east: Passage = [
    [[4969, 2797, 4599, 2798], [4970, 2733, 4535, 2734]],
    [[4967, 2732, 4529, 2733], [4968, 2796, 4529, 2797]],
];
const carts: Passage = [
    [[4966, 2773, 4577, 2774], [4965, 3413, 9633, 3414]],
    [[4921, 3404, 9631, 3405], [4914, 3430, 3233, 3429]],
    [[4915, 3429, 3225, 3428], [4922, 3408, 9623, 3409]],
    [[4965, 3422, 9625, 3423], [4966, 2782, 4569, 2783]],
];
const deep: Passage = [
    ...carts,
    [[4969, 2798, 4567, 2799], [4970, 2734, 4503, 2735]],
    [[4967, 2725, 4486, 2726], [4968, 2789, 4486, 2790]],
];
const mine: Partial<Record<ToolId, [Tile, Passage][]>> = {
    1265: [[[2795, 4579], []], [[2811, 4572], carts], [[2801, 4493], east], [[2801, 4513], east]],
    1267: [[[2770, 4515], deep]], 1269: [[[2812, 4571], carts]],
};
// Only eligible held caskets from obj.pack. The server may give another clue or a different reward.
const caskets: Partial<Record<ToolId, number[]>> = {
    1269: [2714, 2717, 2720, 3511, 3517, 3519],
    1271: [2802, 2804, 2806, 2808, 2810, 2812, 2814, 2816, 2818, 2820, 2822, 2824, 2826, 2828, 2830,
        3583, 3585, 3587, 3589, 3591, 3593, 3595, 3597, 3600, 3603],
    1275: [2724, 2726, 2728, 2730, 2732, 2734, 2736, 2738, 2740, 2742, 2744, 2746, 2748, 2775, 2777,
        2779, 2781, 2784, 2787, 2789, 2791, 3521, 3523, 3527, 3529, 3531, 3533, 3535, 3537, 3539, 3541,
        3543, 3545, 3547, 3549, 3551, 3553, 3555, 3557, 3559, 3561, 3563, 3581],
};

class InvalidExchange extends Error {}

/** Resolve one mining tool, including recovery from an earlier lost head or a broken tool.
 * The enclosing activity owns life changes. Never continue an old action on a fresh life. */
export async function ensureUsablePickaxe(ctx: QuestContext, options: PickaxeOptions = {}) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.player.lifeId !== life ||
            sdk.getStateAge() > 10_000) throw new Error('Pickaxe supply needs a fresh observation of the same living player.');
        return s as BotWorldState & { player: NonNullable<BotWorldState['player']> };
    }
    const eligible = () => eligibleMiningPickaxes(state()).filter(p => !options.itemId || p.id === options.itemId);
    const count = (id: number) => countItems(state().inventory, id);
    const worn = (id: number) => state().equipment.find(i => i.id === id && i.slot === 3);
    const held = () => eligible().find(p => count(p.id) || worn(p.id));
    const slot = (id: number) => {
        const item = state().inventory.find(i => i.id === id);
        if (!item) throw new Error('Missing item ' + id);
        return item;
    };
    const disabled = (itemId: number, source: string) => options.unavailable?.get('i' + itemId + '-' + source)
        ?? options.unavailable?.get(source);
    let stock: ReadonlyMap<number, number> | undefined;
    const bank: QuestStepSupplies = {
        bank: options.bank ?? 'nearest', beforeBank: options.beforeBank,
        keep: options.keep ? new RegExp(options.keep.source + '|pickaxe|^coins$', 'i') : /.*/,
        observeBank(items) {
            stock = new Map(items.map(i => [i.id, i.count]));
            options.observeBank?.(items);
        },
    };
    async function withdraw(ids: number[]) {
        await prepareQuestStep(ctx, { ...bank, slots: 1, withdrawAny: true,
            withdraw: ids.map(id => ({ id, count: 1, name: miningPickaxes.find(p => p.id === id)?.name ?? 'Pickaxe part' })) });
    }
    async function fund(total: number, revisitGround = false) {
        if (count(coins) >= total) return;
        if (options.fund) await options.fund(total);
        else await ensureCoins(ctx, total, { ...bank, slots: 1 + Number(!count(coins)) }, [], {
            revisitSources: revisitGround ? 'ground' : false,
            reserveBread: true, unavailable: disabled(coins, 'bank') ? new Map([['bank', 'Bank unavailable']]) : undefined,
        });
        if (count(coins) < total) throw new Error('Insufficient coins for pickaxe');
    }
    async function pickup(itemId: number, tile?: Tile) {
        const level = tile?.[0] === 3229 ? 2 : 0;
        if (tile) await travel(ctx, ...tile, 2, level);
        if (tile && state().player.level !== level) throw new Error('Wrong floor for pickaxe');
        const drops = await sdk.scanGroundItems(tile ? 6 : 10);
        // Table and crate tiles can be blocked for walking. Allow the normal
        // pickup from beside that exact map object and verify the inventory gain.
        const p = state().player;
        const adjacent = tile && level === 0 && itemId === 1265 &&
            ['2963,3216', '3081,3429', '3009,3342'].includes(tile.join(',')) &&
            Math.max(Math.abs(p.worldX - tile[0]), Math.abs(p.worldZ - tile[1])) === 1;
        const drop = drops.find(i => i.id === itemId && (i.reachable !== false || adjacent) &&
            (!tile || (i.x === tile[0] && i.z === tile[1])));
        if (!drop) throw new Error('Missing or unreachable pickaxe spawn');
        if (held() || count(itemId)) return;
        const result = await bot.pickupItem(drop);
        auditEvent('check', 'pickaxe-pickup', { itemId, x: drop.x, z: drop.z, level: state().player.level,
            message: result.message, received: count(itemId) });
    }
    async function crossMine([id, x, z, stand]: MineSide, [, , endZ, endX]: MineSide) {
        const at = (x: number, z: number) => {
            const p = state().player;
            return p.level === 0 && p.worldX === x && p.worldZ === z;
        };
        await travel(ctx, stand, z, 0);
        const loc = (await sdk.scanNearbyLocs(3)).find(l => l.id === id && l.level === 0 &&
            l.x === x && l.z === z && l.reachable !== false && l.optionsWithIndex.some(o => o.opIndex === 1));
        if (!loc || !at(stand, z)) throw new Error('Missing Haunted Mine approach for ' + id);
        const before = auditFrame(state());
        const result = await sdk.sendInteractLoc(x, z, id, 1);
        if (!result.success) throw new Error(result.message);
        await sdk.waitForCondition(() => at(endX, endZ), 12_000);
        auditEvent('check', 'pickaxe-mine-crossing', { id, x, z, before, after: auditFrame(state()) });
    }
    async function minePickup(itemId: number, tile: Tile, path: Passage) {
        // Locate the current connected room. A contested spawn must be rescanned
        // from the same room without first going back to the entrance.
        const { planRoute } = await import('../../sdk/navgrid/index');
        const p = state().player;
        if (p.level !== 0) throw new Error('Unknown Haunted Mine area');
        const near = (x: number, z: number) => !!planRoute(p.worldX, p.worldZ, x, z, { arrive: 0, maxExpansions: 4096 });
        const from = [path, [], carts, east, deep].find(route => {
            const end = route.at(-1)?.[1];
            return end ? near(end[3], end[2]) : near(2792, 4597);
        });
        if (!from) throw new Error('No known passage from this mine room');
        let common = 0;
        while (common < from.length && from[common] === path[common]) common++;
        for (const [a, b] of from.slice(common).reverse()) await crossMine(b, a);
        for (const [a, b] of path.slice(common)) await crossMine(a, b);
        await pickup(itemId, tile);
    }
    async function reattach(pick: Pick) {
        const head = parts[pick.id].head;
        const a = count(handle), b = count(head);
        const result = await sdk.sendUseItemOnItem(slot(handle).slot, slot(head).slot);
        await sdk.waitForTicks(2);
        if (!count(pick.id) && count(handle) === a && count(head) === b) throw new Error(result.message || 'No reassembly');
        if (count(pick.id) !== 1 || count(handle) !== a - 1 || count(head) !== b - 1)
            throw new InvalidExchange('Unconfirmed pickaxe head and handle exchange');
    }
    async function repair(pick: Pick) {
        const { broken, fee } = parts[pick.id];
        await fund(fee);
        if (held()) return;
        await travel(ctx, ...nurmof.tile, 2);
        const before = count(broken), gp = count(coins);
        const target = state().nearbyNpcs.find(n => n.id === 594 && n.reachable !== false);
        if (!target || gp < fee || held()) return;
        await bot.useItemOnNpc(slot(broken), target);
        state();
        await continueDialog(ctx, [/^Yes, please\.$/i]);
        if (!count(pick.id) && gp === count(coins) && before === count(broken)) return;
        if (count(pick.id) !== 1 || count(broken) !== before - 1 || gp - count(coins) !== fee)
            throw new InvalidExchange('Unconfirmed Nurmof repair or payment');
    }
    // buyShopSupply travels to plane zero. Bolkoy's stock is upstairs in the tree village.
    async function bolkoy(shop: Shop) {
        for (let attempt = 0; attempt < 3; attempt++) {
            await travel(ctx, ...shop.tile, 2, 1);
            if (state().player.level !== 1 || held()) return;
            let cost: number;
            try {
                await bot.openShop(shop.npc);
                const inventory = state().shop;
                const row = inventory.shopItems.find(i => i.id === 1265);
                if (!inventory.isOpen || !row || row.count < 1 || !Number.isSafeInteger(row.buyPrice) || row.buyPrice < 1)
                    throw new Error(!row ? 'missing-row' : !row.count ? 'zero-stock' : 'invalid-price');
                cost = row.buyPrice;
                const before = count(coins);
                if (before >= cost && !held()) {
                    await bot.buyFromShop(row, 1);
                    if ((count(1265) || before !== count(coins)) && (count(1265) !== 1 || before - count(coins) !== cost))
                        throw new InvalidExchange('Unconfirmed Bolkoy purchase');
                    return;
                }
            } finally {
                if (state().shop.isOpen) await bot.closeShop();
            }
            if (attempt < 2) await fund(cost);
        }
    }
    async function buy(shop: Shop, itemId: ToolId) {
        if (shop.id === 'bolkoy') return bolkoy(shop);
        // Bob is already selected by the tool planner. Only use a local opportunity before leaving.
        // The shop still quotes its live price and funds any outstanding deficit in the usual way.
        if (shop.id === 'bob' && itemId === 1265 && !options.fund && !disabled(coins, 'rogue') &&
            count(coins) < 12 && inRogueArea(state().player)) {
            const before = count(coins), start = auditFrame(state());
            await ensureCoins(ctx, 12, { ...bank, slots: 1 + Number(!before) }, [], { localRogue: true, reserveBread: true });
            auditEvent('check', 'pickaxe-local-reserve', { source: shop.id, itemId, target: 12,
                before, after: count(coins), state: start, resultState: auditFrame(state()) });
            if (held()) return;
        }
        let balance = count(coins);
        const purchase = (tile: Tile) => buyShopSupply(ctx, { ...shop, tile, itemId }, () => Number(!held()), {
            fund: async target => {
                await fund(shop.id === 'bob' ? Math.max(12, target) : target, shop.id === 'bob');
                balance = count(coins);
            },
            onPurchase: receipt => {
                if (receipt.acquired !== 1 || receipt.coinsSpent !== receipt.price)
                    throw new InvalidExchange('Unconfirmed pickaxe purchase or payment');
            },
        });
        try {
            await purchase(shop.tile);
        } catch (error) {
            if (error instanceof ShopSupplyError && error.reason === 'no-effect' && balance > count(coins)) {
                await sdk.waitForTicks(2);
                if (!count(itemId)) throw new InvalidExchange('Pickaxe payment observed without the tool');
                return;
            }
            if (shop.id !== 'khazard' || !(error instanceof ShopSupplyError) ||
                !['unreachable', 'shop-unavailable'].includes(error.reason)) throw error;
            if (!held()) await purchase([2655, 3152]);
        }
    }

    const combatReady = () => state().player.combatLevel >= 25 && state().player.hp >= 16;
    const inMine = () => state().player.worldX >= 2688 && state().player.worldX < 2816 &&
        state().player.worldZ >= 4416 && state().player.worldZ < 4608;
    async function drop(pick: Pick, area: 'dwarf' | 'rock-crab' | 'possessed') {
        const dwarf = area === 'dwarf', crab = area === 'rock-crab';
        // m43_71 has a dormant pickaxe at 2792,4597 outside reward doors 4963/4964.
        // Stand one tile south. Entering the crystal room to the west requires its key.
        const entrance = area === 'possessed' && state().player.worldX >= 2752;
        const tile: Tile = dwarf ? [2999, 3449] : crab ? [2671, 3724] :
            entrance ? [2792, 4596] : [2716, 4443];
        const monsters = dwarf ? [118, 120, 121] : crab ? [1265, 1267] : [1536];
        const fight = { name: dwarf ? 'Dwarf' : crab ? 'Rock Crab' : 'Possessed Pickaxe',
            hitpoints: dwarf ? 26 : 50, incomingHit: dwarf || crab ? 3 : 8, minimumFood: 1, meleeLevel: 15 };
        const meals = new RegExp('(?!bread$)' + questFood.source, 'i');
        const plan = planQuestFight(ctx, fight, { meals });
        await travel(ctx, ...tile, dwarf ? 3 : entrance ? 0 : 1);
        // Allow dormant targets to wake on approach. A nearby iron
        // pickaxe spawn at 2672,3728 must never count as a crab's drop.
        await sdk.waitForTicks(2);
        const select = () => monsters.map(type => availableQuestTarget(state(), type)).find(Boolean);
        let candidate = select();
        if (entrance && !candidate && combatReady() && !held()) {
            // opnpc1 on the dormant form starts the same transformation as proximity.
            const idle = state().nearbyNpcs.find(n => n.id === 1537 && n.reachable !== false &&
                (n.tileX ?? n.x) === 2792 && (n.tileZ ?? n.z) === 4597 &&
                n.optionsWithIndex.some(o => o.opIndex === 1 && /^Take$/i.test(o.text)));
            if (!idle) return;
            await sdk.sendInteractNpc(idle.index, 1);
            await sdk.waitForTicks(2);
            candidate = select();
            if (candidate?.index !== idle.index) return;
        }
        const target = candidate;
        if (!target || !combatReady() || held()) return;
        const baseline = new Set((await sdk.scanGroundItems(12)).filter(i => i.id === pick.id).map(i => i.x + ',' + i.z));
        let x = target.tileX ?? target.x, z = target.tileZ ?? target.z;
        const started = state().tick;
        let lastHp = target.hp;
        // The mine timer can switch the same living NPC to 1537 between
        // hits. Keep the original baseline and source attempt through that
        // transition, including a finishing hit from automatic retaliation.
        let opponent = target;
        for (;;) {
            await fightQuestNpc(ctx, opponent, fight, plan, {
                meals, retreat: () => travel(ctx, tile[0], tile[1] - 9, 2),
                won: () => {
                    const npc = state().nearbyNpcs.find(n => n.id === target.id && n.index === target.index);
                    if (npc) { x = npc.tileX ?? npc.x; z = npc.tileZ ?? npc.z; lastHp = npc.hp; }
                    return !!held();
                },
            });
            if (held()) return;
            await sdk.waitForTicks(2);
            if (area !== 'possessed' || lastHp === 0) break;
            const match = () => state().nearbyNpcs.find(n => n.index === target.index);
            let npc = match();
            if (npc?.id !== 1537 || !state().player.combat.inCombat) break;
            auditEvent('check', 'pickaxe-dormant', { index: target.index, lastHp, state: auditFrame(state()) });
            // Combat can clear before the stationary form wakes. Only
            // follow this index while adjacent to its known spawn.
            while (npc?.id === 1537 && combatReady() &&
                (npc.tileX ?? npc.x) === 2792 && (npc.tileZ ?? npc.z) === 4597 &&
                state().player.level === 0 && Math.max(Math.abs(state().player.worldX - 2792),
                    Math.abs(state().player.worldZ - 4597)) <= 1) {
                await sdk.waitForTicks(1);
                npc = match();
            }
            if (npc?.id !== target.id) break;
            x = npc.tileX ?? npc.x;
            z = npc.tileZ ?? npc.z;
            lastHp = npc.hp;
            if (lastHp === 0) {
                await sdk.waitForTicks(2);
                break;
            }
            if (!combatReady() || select()?.index !== target.index) break;
            opponent = npc;
        }
        const after = state();
        const current = after.nearbyNpcs.find(n => n.index === target.index);
        const same = current?.id === target.id ? current : undefined;
        // hauntedmine_misc.rs2 can change 1536 back to 1537 while alive.
        // Losing the active form alone must never authorize a ground pickup.
        if (area === 'possessed' && lastHp !== 0 && same?.hp !== 0 &&
            !after.combatEvents.some(e => e.type === 'kill' && e.sourceType === 'player' &&
                e.targetType === 'npc' && e.targetIndex === target.index && e.tick > started && e.tick <= after.tick)) {
            auditEvent('setback', 'pickaxe-encounter-interrupted', {
                source: area, itemId: pick.id, npcId: target.id, index: target.index, x, z, lastHp,
                currentNpcId: current?.id, dormant: current?.id === 1537, state: auditFrame(after),
            });
            return;
        }
        if ((same && same.hp !== 0) || baseline.has(x + ',' + z)) return;
        const loot = (await sdk.scanGroundItems(12)).find(i => i.id === pick.id && i.x === x && i.z === z && i.reachable !== false);
        auditEvent('check', 'pickaxe-drop', { source: area, itemId: pick.id, npcId: target.id, index: target.index,
            x, z, available: !!loot, state: auditFrame(state()) });
        if (loot && !held()) await bot.pickupItem(loot);
    }
    async function trail(itemId: ToolId) {
        const id = options.trailCasketId!;
        const casket = slot(id);
        const open = casket.optionsWithIndex.find(op => /^Open$/i.test(op.text));
        if (!open || !caskets[itemId]?.includes(id)) return;
        const before = count(id);
        await sdk.sendUseItem(casket.slot, open.opIndex);
        await sdk.waitForTicks(3);
        if (state().modalInterface === 6960) await bot.closeInterface();
        if (sdk.getDialog()?.isOpen) await continueDialog(ctx);
        if (count(itemId) && count(id) !== before - 1) throw new InvalidExchange('No casket consumed for trail reward');
    }
    const atTable = () => state().nearbyLocs.some(l => l.id === 4464 && l.reachable !== false);
    async function table() {
        const loc = state().nearbyLocs.find(l => l.id === 4464 && l.reachable !== false);
        if (!loc) return;
        await bot.interactLoc(loc, 1);
        await sdk.waitForTicks(2);
        if (!count(1265)) return;
        questPhase('pickaxe-waiting', 'Checking the Castle Wars pickaxe after the match');
        while (state().player.worldX < 2432 && count(1265)) {
            await options.checkpoint?.();
            await sdk.waitForTicks(5);
        }
        const p = state().player;
        if (p.level !== 0 || Math.max(Math.abs(p.worldX - 2441), Math.abs(p.worldZ - 3090)) > 2 || !count(1265))
            throw new InvalidExchange('No verified Castle Wars exit carrying the pickaxe');
    }

    function sources(goal: Goal): Source[] {
        if (goal !== 'pickaxe') {
            const equipped = worn(goal);
            const choices: Source[] = [];
            if (equipped) choices.push({ id: 'worn', itemId: goal, work: async () => {
                const item = worn(goal);
                if (item) await bot.unequipItem(item);
            } });
            if (stock?.get(goal)) choices.push({ id: 'bank', itemId: goal, work: () => withdraw([goal]) });
            if (goal >= 480 && goal <= 490) choices.push({ id: 'lost-head', itemId: goal, work: () => pickup(goal) });
            return choices;
        }
        const picks = eligible();
        const choices: Source[] = [];
        const bankIds = picks.map(p => p.id).filter(id => !disabled(id, 'bank') && (!stock || stock.get(id)));
        if (bankIds.length) choices.push({ id: 'bank', itemId: bankIds[0]!, work: () => withdraw(bankIds) });
        // Resolve recoverable possessions across all tiers before acquiring another tool.
        for (const pick of picks) {
            const { head, broken } = parts[pick.id];
            choices.push({ id: 'reattach', itemId: pick.id, requires: [handle, head], work: () => reattach(pick) },
                { id: 'repair', itemId: pick.id, requires: [broken], work: () => repair(pick) });
        }
        for (const pick of picks.reverse()) {
            const itemId = pick.id;
            const spawn = (tile: Tile, accessible?: () => boolean) => choices.push({
                id: 'spawn-' + tile.join('-'), itemId, work: () => pickup(itemId, tile),
                blocked: () => accessible && !accessible() ? 'No access to this mine' : undefined,
            });
            const shop = (seller: Shop) => choices.push({ id: seller.id, itemId, work: () => buy(seller, itemId),
                blocked: () => seller.eligible && !seller.eligible(ctx) ? 'No local shop access' : undefined });
            for (const tile of spawns[itemId] ?? []) spawn(tile);
            if (itemId === 1265) {
                shop({ id: 'bob', npc: /^Bob$/i, tile: [3231, 3203] });
                choices.push({ id: 'dwarf', itemId, work: () => drop(pick, 'dwarf'),
                    blocked: () => combatReady() ? undefined : 'Dwarf combat requirements' });
                for (const seller of stores) shop(seller);
            }
            shop(nurmof);
            if (itemId === 1265 || itemId === 1267) {
                choices.push({ id: 'rock-crab', itemId, work: () => drop(pick, 'rock-crab'),
                    blocked: () => combatReady() ? undefined : 'Rock Crab combat requirements' });
            }
            if (itemId === 1265) {
                for (const z of [9431, 9442]) spawn([3288, z], () => state().questJournal?.[7379] === 'complete' ||
                    Math.max(Math.abs(state().player.worldX - 3288), Math.abs(state().player.worldZ - z)) < 32);
                choices.push({ id: 'castle-wars', itemId, work: table,
                    blocked: () => atTable() ? undefined : 'No table in an active match' });
            }
            for (const [tile, minePath] of mine[itemId] ?? []) choices.push({
                id: 'spawn-' + tile.join('-'), itemId, minePath, work: () => minePickup(itemId, tile, minePath),
                blocked: () => inMine() ? undefined : 'No access to this mine',
            });
            if (itemId !== 1265) choices.push({ id: 'possessed', itemId,
                blocked: () => combatReady() && inMine() ? undefined : 'Requires an accessible Haunted Mine encounter',
                work: () => drop(pick, 'possessed') });
            if (caskets[itemId]) choices.push({ id: 'trail-reward', itemId, work: () => trail(itemId), blocked: () =>
                options.trailCasketId && caskets[itemId]?.includes(options.trailCasketId) && count(options.trailCasketId) &&
                state().inventory.length <= 22 ? undefined : 'No eligible held casket with room for the reward' });
        }
        return choices;
    }

    const failed = new Map<string, string>(), skipped = new Set<string>();
    // Temporary stock, spawn and drop misses must still retry. Two consecutive
    // travel failures ending at the same tile retire only that route for this call.
    const stalled = new Map<string, string>(), unreachable = new Map<string, string>();
    function receipt(pick: Pick, source: string) {
        const current = state();
        auditEvent('milestone', 'requirement-satisfied', { goal: 'pickaxe', itemId: pick.id, source, target: 1,
            tick: current.tick, carried: count(pick.id), equipped: !!worn(pick.id), state: auditFrame(current) });
        return { itemId: pick.id, source, tick: current.tick, state: current };
    }
    for (;;) {
        const ready = held();
        if (ready) return receipt(ready, count(ready.id) ? 'pack' : 'worn');
        if (!eligible().length) throw new Error('No requested pickaxe usable at the current Mining level');
        const step = nextRequirement<Goal, Source>('pickaxe', {
            key: String, met: goal => goal === 'pickaxe' ? !!held() : count(goal) > 0, sources,
            unavailable(goal, candidate) {
                const { id, itemId } = candidate;
                const key = itemId + ':' + id;
                const reason = disabled(itemId, id) ?? failed.get(key) ?? unreachable.get(key) ?? candidate.blocked?.();
                if (reason === undefined) return false;
                if (!skipped.has(key)) {
                    auditEvent('decision', 'requirement-source-skipped', { goal, source: id, itemId, reason, state: auditFrame(state()) });
                    skipped.add(key);
                }
                return true;
            },
        });
        if (!step) {
            if (!failed.size) {
                if (unreachable.size) throw new Error('No reachable pickaxe source: ' + [...unreachable.values()].join(' / '));
                throw new Error('No eligible pickaxe source');
            }
            questPhase('pickaxe-waiting', { failures: Object.fromEntries(failed) }, 'Waiting for a pickaxe source to recover');
            await options.checkpoint?.();
            await sdk.waitForTicks(10);
            failed.clear();
            skipped.clear();
            stock = undefined;
            continue;
        }
        const { source, goal, path } = step;
        const { id, itemId } = source;
        if (id !== 'bank') await options.beforeTravel?.();
        if (held() || (goal !== 'pickaxe' && count(goal))) continue;
        if (goal === 'pickaxe' && !eligible().some(pick => pick.id === itemId)) continue;
        if (state().inventory.length >= 28 && id !== 'bank' && !['repair', 'reattach'].includes(id))
            await prepareQuestStep(ctx, { ...bank, slots: 1 });
        if (held() || source.requires?.some(req => req !== 'pickaxe' && !count(req))) continue;
        for (const part of source.requires ?? []) {
            if (part !== 'pickaxe') auditEvent('check', 'pickaxe-component', {
                itemId: part, count: count(part), source: id, tick: state().tick, path,
            });
        }
        const event = { goal: 'pickaxe', itemId, source: id, path, before: count(itemId), requested: 1,
            state: auditFrame(state()) };
        questPhase('pickaxe-acquisition', event, 'Obtaining a pickaxe from ' + id);
        auditEvent('decision', 'requirement-source', event);
        let reason: string | undefined, destination: string | undefined;
        try {
            await source.work();
        } catch (error) {
            state();
            if (error instanceof TaskUpdateAccepted || error instanceof InvalidExchange || error instanceof CoinReturnError) throw error;
            reason = error instanceof ShopSupplyError ? error.reason : String(error);
            if (error instanceof Error) destination = /^Could not travel to ([^:]+):/.exec(error.message)?.[1];
        }
        state();
        await sdk.waitForTicks(1);
        const tool = held();
        // A pickup deep in the mine is unusable until the return path is confirmed.
        // Keep this outside acquisition fallback so a failed crossing cannot be credited.
        if (tool && source.minePath) {
            for (const [a, b] of source.minePath.slice().reverse()) await crossMine(b, a);
            if (held()?.id !== tool.id) throw new Error('Lost pickaxe before returning to the mine entrance');
        }
        const actual = goal === 'pickaxe' && tool ? tool.id : itemId;
        const after = count(actual);
        const received = goal === 'pickaxe' ? !!tool : after > 0;
        if (!received) {
            reason ??= 'No usable item gained';
            const key = itemId + ':' + id;
            if (destination) {
                const { worldX, worldZ, level } = state().player;
                const stop = [worldX, worldZ, level, destination].join(',');
                if (stalled.get(key) === stop) unreachable.set(key, reason);
                else stalled.set(key, stop);
            } else stalled.delete(key);
            if (!unreachable.has(key)) failed.set(key, reason);
        }
        auditEvent(received ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...event, itemId: actual, after, acquired: after - event.before, remaining: Number(!received),
            reason, outcome: received ? 'complete' : 'failed', resultState: auditFrame(state()),
        });
        if (tool) return receipt(tool, goal === 'pickaxe' && (tool.id === itemId || id === 'bank') ? id : 'pack');
        await options.checkpoint?.();
    }
}
