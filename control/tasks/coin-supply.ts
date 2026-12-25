import { pocketCooldown } from './pickpocket-timing';
import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState } from '../../sdk/types';
import { nextRequirement, type RequirementSource } from '../requirements';
import { onKaramja } from './bread-merchants';
import { BreadReturnError } from './bread-loot';
import { inWatchRoom, watchRoomBlocker, withWatchmen } from './bread-thieving';
import { TaskUpdateAccepted } from './update-checkpoint';
import { questFood } from './quests/quest-combat';
import { journalText, prepareQuestStep, questPhase, readQuest, travel, walk, type QuestBankVisit, type QuestContext, type QuestStepSupplies } from './quests/shared';

type Tile = readonly [number, number];
type Pocket = { id: string; level: number; types: number[]; spots: Tile[]; extra?: boolean };
type Source = RequirementSource<string, () => Promise<void>> & { blocked?: () => string | undefined };
export type CoinSupplyOptions = {
    /** true repeats all sources. 'ground' only retries mapped spawns for one respawn window per actual gain. */
    revisitSources?: boolean | 'ground';
    /** Optional reserve before leaving a nearby Rogue. No travel, bank visit or guarantee of a balance. */
    localRogue?: boolean;
    reserveBread?: boolean;
    /** Funding production must not consume the parent meal allocation. */
    protectFood?: boolean;
    unavailable?: ReadonlyMap<string, string>;
    withdrawCoins?: (target: number, slots: number, visit: QuestBankVisit) => Promise<void>;
};

const coins = 995;

/** Limit local earning to the map squares that already contain Rogues. Never route to either square. */
export function inRogueArea(player: BotWorldState['player']) {
    return !!player && player.level === 0 && Math.floor(player.worldZ / 64) === 61 &&
        [48, 51].includes(Math.floor(player.worldX / 64));
}
// NPC pack IDs and current-level requirements in skill_thieving/configs/pickpocking/pickpocket.dbrow.
// Never travel to the Wilderness for a Rogue. Watchmen use the existing Watchtower access rules.
const pockets: Pocket[] = [
    { id: 'citizens', level: 1, types: [1, 2, 3, 4, 5, 6, 16, 24, 25],
        spots: [[3217, 3226], [3278, 3187], [3017, 3238], [3237, 3398]] },
    { id: 'farmer', level: 10, types: [7], spots: [[2652, 3351], [3227, 3290]] },
    { id: 'warrior', level: 25, types: [15, 18], spots: [[2632, 3299], [3292, 3169]] },
    { id: 'rogue', level: 32, types: [187], spots: [], extra: true },
    { id: 'guard', level: 40, types: [9, 10, 32], spots: [[2661, 3309], [2965, 3384]] },
    { id: 'fremennik', level: 45, types: [1305, 1306, 1307, 1308, 1309, 1310, 1311, 1312, 1313, 1314], spots: [[2642, 3677]] },
    { id: 'knight', level: 55, types: [23, 26], spots: [[2652, 3318]] },
    { id: 'watchman', level: 65, types: [34], spots: [], extra: true },
    { id: 'paladin', level: 70, types: [20], spots: [[2657, 3307]], extra: true },
    { id: 'gnome', level: 75, types: [66, 67, 68, 159, 160, 161, 168, 169], spots: [[2480, 3408]], extra: true },
    { id: 'hero', level: 80, types: [21], spots: [[2647, 3306]], extra: true },
];

// Ground-floor spawns in m50_54 and m43_49. Never assume a fare to or from Karamja.
const piles = [
    { id: 'ground-varrock-west', x: 3228, z: 3504 },
    { id: 'ground-varrock-east', x: 3232, z: 3500 },
    { id: 'ground-brimhaven-1', x: 2765, z: 3198 },
    { id: 'ground-brimhaven-2', x: 2767, z: 3197 },
    { id: 'ground-brimhaven-3', x: 2767, z: 3199 },
    { id: 'ground-brimhaven-4', x: 2768, z: 3198 },
    { id: 'ground-brimhaven-5', x: 2772, z: 3197 },
];
export const coinSupplySourceIds = ['bank', ...pockets.map(p => p.id), 'ground-local', ...piles.map(p => p.id)] as const;

// Scarface Pete's mansion, m43_49. These piles require an existing Black Arm route.
// Never progress Heroes' Quest, acquire Grip's keyring, or search the chest for a coin deficit.
const keyring = 1588;
const garv = { id: 2627, loc: [2774, 3187], outside: [2774, 3187], inside: [2774, 3188] } as const;
const treasure = { id: 2621, loc: [2764, 3197], outside: [2763, 3197], inside: [2764, 3197] } as const;
const inTreasureRoom = (x: number, z: number) => x >= 2764 && x <= 2773 && z >= 3196 && z <= 3199;
export class CoinReturnError extends Error {}

function mansionBlock(ctx: QuestContext) {
    if (!countItems(ctx.sdk.getInventory(), keyring)) return "Requires Grip's keyring in inventory";
    if (readQuest(ctx, 7345) !== 'complete') return 'Requires completed Shield of Arrav';
    const hero = readQuest(ctx, 7363);
    if (hero !== 'in-progress' && hero !== 'complete') return "Requires Heroes' Quest mansion access";
}

async function mansionPickup(ctx: QuestContext, pile: typeof piles[number], state: () => BotWorldState,
    pickup: () => Promise<void>) {
    const { sdk } = ctx;
    const player = () => state().player!;
    const at = ([x, z]: Tile) => player().level === 0 && player().worldX === x && player().worldZ === z;
    // Both gangs turn the same quest-list row green. Check the journal for the actual route.
    const shield = await journalText(ctx, 7345, /^Shield of Arrav$/i);
    state();
    if (!/I searched the Black Arm Gang Headquarters/i.test(shield)) throw new Error('Requires Black Arm membership');
    if (readQuest(ctx, 7363) !== 'complete') {
        const hero = await journalText(ctx, 7363, /^Heroes' Quest$/i);
        state();
        if (!/I presented myself to Grip/i.test(hero)) throw new Error('Requires papers already presented to Grip');
    }
    async function cross(door: typeof garv | typeof treasure, entered: boolean) {
        const from: Tile = entered ? door.outside : door.inside;
        const to: Tile = entered ? door.inside : door.outside;
        if (!at(from)) await walk(ctx, ...from, 0);
        const [x, z] = door.loc;
        // open_and_close_door temporarily rotates the loc for three ticks.
        for (let attempt = 1; attempt <= 3 && !at(to); attempt++) {
            if (!at(from)) throw new Error('Wrong side of mansion door ' + door.id);
            const visible = (await sdk.scanNearbyLocs(3)).some(l => l.x === x && l.z === z && l.id === door.id && l.level === 0);
            if (!visible) {
                await sdk.waitForTicks(3);
                continue;
            }
            const key = state().inventory.find(i => i.id === keyring);
            const unlock = door === treasure && entered;
            if (unlock && !key) throw new Error("Grip's keyring no longer available");
            const result = unlock ? await sdk.sendUseItemOnLoc(key!.slot, x, z, door.id)
                : await sdk.sendInteractLoc(x, z, door.id, 1);
            for (let tick = 0; tick < 8 && !at(to) && !state().dialog.isOpen; tick++) await sdk.waitForTicks(1);
            auditEvent('check', 'quest-coin-mansion-door', { source: pile.id, door: door.id, entered, attempt,
                success: at(to), from, to, result, state: auditFrame(state()) });
            if (state().dialog.isOpen) {
                await sdk.sendCloseModal();
                break;
            }
        }
        if (!at(to)) throw new Error('Could not cross mansion door ' + door.id);
    }
    const inMansion = () => player().level === 0 && player().worldX >= 2759 && player().worldX <= 2782 &&
        player().worldZ >= 3188 && player().worldZ <= 3199;
    const inside = () => inMansion() && inTreasureRoom(player().worldX, player().worldZ);
    try {
        if (!inMansion()) {
            await travel(ctx, ...garv.outside, 0);
            await cross(garv, true);
        }
        if (!inside()) await cross(treasure, true);
        // The eastern pile also requires crossing an ordinary interior door.
        await walk(ctx, pile.x, pile.z, 0);
        if (!inside()) throw new Error('Lost the treasure room approach');
        await pickup();
    } finally {
        try {
            if (inside()) await cross(treasure, false);
            if (inMansion()) await cross(garv, false);
        } catch (error) {
            state();
            if (error instanceof TaskUpdateAccepted) throw error;
            throw new CoinReturnError('Could not verify the return from Scarface Pete’s mansion.', { cause: error });
        }
    }
}

// Both Varrock spawns are inside the brick enclosure on m50_54. A successful
// walk within two tiles can stop outside it. Use the sewer manhole and the
// second ladder on m50_154. Each climb preserves x, plane and z modulo 6400.
function varrockCoins(ctx: QuestContext, state: () => BotWorldState) {
    const { bot, sdk } = ctx;
    const player = () => state().player!;
    const at = (x: number, z: number) => player().worldX === x && player().worldZ === z && player().level === 0;
    const inside = () => {
        const { worldX: x, worldZ: z, level } = player();
        const limits = [[3230, 3231], [3229, 3232], [3228, 3233], [3227, 3233],
            [3226, 3231], [3226, 3231], [3227, 3230]][z - 3499];
        return level === 0 && !!limits && x >= limits[0]! && x <= limits[1]!;
    };
    const below = () => player().level === 0 && player().worldZ >= 9856 && player().worldZ < 9920 &&
        player().worldX >= 3200 && player().worldX < 3328;
    let returning = false;
    async function cross(x: number, z: number, standZ: number, toZ: number, ids: number[]) {
        if (!at(x, standZ)) await walk(ctx, x, standZ, 0);
        for (let attempt = 1; attempt <= 3 && at(x, standZ); attempt++) {
            const loc = (await sdk.scanNearbyLocs(3)).find(l =>
                l.x === x && l.z === z && l.level === 0 && ids.includes(l.id));
            if (!at(x, standZ)) break;
            if (!loc) { await sdk.waitForTicks(2); continue; }
            const action = await bot.interactLoc(loc, 1);
            for (let n = 0; n < (loc.id === 881 ? 2 : 8) && at(x, standZ); n++) await sdk.waitForTicks(1);
            auditEvent('check', 'quest-coin-varrock-crossing', { x, z, id: loc.id, attempt,
                standZ, toZ, arrived: at(x, toZ), message: action.message, state: auditFrame(state()) });
        }
        if (!at(x, toZ)) throw new Error('Unconfirmed Varrock sewer crossing at ' + [x, z]);
    }
    return {
        async enter() {
            if (!inside() && !below()) {
                await travel(ctx, 3237, 3459, 0);
                if (!at(3237, 3459)) throw new Error('Missing Varrock manhole approach.');
                returning = true;
                await cross(3237, 3458, 3459, 9859, [881, 882]);
            }
            returning = true;
            if (below()) await cross(3230, 9904, 9903, 3503, [1755]);
            if (!inside()) throw new Error('Not inside the Varrock coin enclosure.');
        },
        async leave() {
            if (!returning) return;
            try {
                if (inside()) await cross(3230, 3504, 3503, 9903, [1754]);
                if (below()) await cross(3237, 9858, 9859, 3459, [1755]);
                if (!at(3237, 3459)) throw new Error('Not beside the Varrock manhole.');
                returning = false;
            } catch (error) {
                state();
                if (error instanceof TaskUpdateAccepted) throw error;
                throw new CoinReturnError('Could not verify the return from the Varrock coin enclosure.', { cause: error });
            }
        },
    };
}

export class CoinSourcesExhausted extends Error {}

export async function ensureCoins(ctx: QuestContext, target: number, bank: QuestStepSupplies = {},
    nearbySpots: readonly Tile[] = [], options: CoinSupplyOptions = {}) {
    if (!Number.isSafeInteger(target) || target < 0) throw new Error('Invalid quest coin target.');
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Quest coins require fresh state from the same living player.');
        }
        return s;
    }
    const held = () => countItems(state().inventory, coins);
    const missing = () => Math.max(0, target - held());
    if (!missing()) return;
    const meals = options.reserveBread ? new RegExp(`(?!bread$)${questFood.source}`, questFood.flags) : questFood;
    const root = { goal: 'coins', itemId: coins, target };
    const earning = () => questPhase('quest-earn-coins', { target, carried: held() }, `Earning ${target} coins for quest supplies`);
    const reserveOrigin = options.localRogue ? { ...state().player! } : undefined;
    const local = (x: number, z: number) => !reserveOrigin ||
        Math.max(Math.abs(reserveOrigin.worldX - x), Math.abs(reserveOrigin.worldZ - z)) <= 8;
    const pickable = (pocket: Pocket) => sdk.getNearbyNpcs().filter(n => pocket.types.includes(n.id) &&
        local(n.tileX ?? n.x, n.tileZ ?? n.z) &&
        n.hp !== 0 && !n.inCombat && n.reachable !== false && n.optionsWithIndex.some(o => /^pickpocket$/i.test(o.text)));
    const thieving = () => sdk.getSkill('Thieving')?.level ?? 0;
    // The caller's slot budget includes the coin stack only when starting without one.
    const reserved = Math.max(0, (bank.slots ?? 0) - Number(!held()));
    const spare = () => 28 - state().inventory.length - Number(!held()) - reserved;
    let reached = false;
    // The server checks each optional reward independently. Leave space for eight air runes
    // and three unstackable items as well as the coin stack and the caller's tool.
    function localReady() {
        const player = state().player!;
        return inRogueArea(player) && local(player.worldX, player.worldZ) && player.hp > 4 &&
            !player.combat?.inCombat && spare() >= 4;
    }
    if (reserveOrigin) {
        const rogue = pockets.find(p => p.id === 'rogue')!;
        if (!localReady() || thieving() < rogue.level || options.unavailable?.has(rogue.id)) return;
        // Recheck the current scene for a few ticks. Never seek another target area.
        for (let attempt = 1; attempt <= 3 && !pickable(rogue).length; attempt++) {
            auditEvent('check', 'quest-rogue-unavailable', { ...root, attempt, state: auditFrame(state()) });
            await sdk.waitForTicks(1);
            if (!localReady()) return;
        }
    }

    // m41_52 encloses the southern farmer. The west stile occupies (2638..2639,3350).
    // skill_agility/scripts/shortcuts.rs2 [oploc1,fullstyle] moves the player one tile beyond it.
    function inWheatField() {
        const { worldX: x, worldZ: z, level } = state().player!;
        if (level !== 0 || z < 3341 || z > 3354) return false;
        const west = [2641, 2640, 2640, 2640, 2641, 2641, 2641, 2640, 2639, 2640, 2639, 2639, 2640, 2641];
        const east = [2655, 2655, 2656, 2656, 2656, 2655, 2655, 2655, 2655, 2656, 2657, 2656, 2655, 2655];
        return x >= west[z - 3341]! && x <= east[z - 3341]!;
    }
    async function crossStile(entered: boolean) {
        const from = entered ? 2637 : 2640, to = entered ? 2640 : 2637;
        const at = (x: number) => {
            const p = state().player!;
            return p.level === 0 && p.worldX === x && p.worldZ === 3350;
        };
        if (!at(from)) await travel(ctx, from, 3350, 0);
        for (let attempt = 1; attempt <= 3 && !at(to); attempt++) {
            const stile = (await sdk.scanNearbyLocs(3)).find(l => l.id === 993 && l.level === 0 && l.x === 2638 && l.z === 3350);
            if (!at(from) || !stile) break;
            const result = await sdk.sendInteractLoc(stile.x, stile.z, stile.id, 1);
            for (let n = 0; n < 12 && !at(to); n++) await sdk.waitForTicks(1);
            auditEvent('check', 'quest-coin-farmer-stile', { entered, attempt, success: at(to), result, state: auditFrame(state()) });
        }
        if (!at(to)) throw new Error('Could not verify the Ardougne farm crossing');
    }
    async function leaveField() {
        if (!inWheatField()) return;
        try {
            await crossStile(false);
        } catch (error) {
            state();
            if (error instanceof TaskUpdateAccepted) throw error;
            throw new CoinReturnError('Could not return from the Ardougne wheat field.', { cause: error });
        }
    }

    function rogueSample() {
        if (!options.localRogue) return;
        const s = state();
        return { tick: s.tick, lifeId: s.player!.lifeId,
            xp: s.skills.find(skill => skill.name === 'Thieving')?.experience };
    }

    async function visit(pocket: Pocket) {
        const origin = state().player!;
        const distance = ([x, z]: Tile) => Math.max(Math.abs(origin.worldX - x), Math.abs(origin.worldZ - z));
        const spots = pocket.id === 'citizens' ? [...nearbySpots, ...pocket.spots] : [...pocket.spots];
        const route: (Tile | undefined)[] = options.localRogue || onKaramja(ctx) ? [] : spots.sort((a, b) => distance(a) - distance(b));
        if (pickable(pocket).length) route.unshift(undefined);
        for (const tile of route) {
            if (tile) {
                try {
                    if (pocket.id === 'farmer') {
                        if (tile[0] === 2652 && tile[1] === 3351) {
                            if (!inWheatField()) await crossStile(true);
                        } else await leaveField();
                    }
                    await travel(ctx, ...tile, 3);
                } catch (error) {
                    state();
                    if (!(error instanceof Error) || !error.message.startsWith('Could not travel')) throw error;
                    auditEvent('setback', 'quest-coin-route', { source: pocket.id, tile, reason: error.message });
                    continue;
                }
            }
            reached = true;
            let misses = 0, previous = -1;
            while (missing() && misses < 12 && thieving() >= pocket.level) {
                const p = state().player!;
                if (reserveOrigin && !localReady()) return;
                if (pocket.extra && spare() < 1) return;
                const npc = pickable(pocket).sort((a, b) =>
                    Number(a.index === previous) - Number(b.index === previous) || a.distance - b.distance)[0];
                if (!npc) {
                    if (!tile) break;
                    misses++;
                    await sdk.waitForTicks(3);
                    continue;
                }
                if (p.hp <= 4) {
                    const food = options.protectFood ? undefined : sdk.findInventoryItem(meals);
                    if (food) await bot.eatFood(food);
                    if (state().player!.hp <= 4) {
                        questPhase('quest-coin-recover-health', 'Recovering health before pickpocketing again');
                        while (state().player!.hp < Math.min(7, p.maxHp)) await sdk.waitForTicks(10);
                        earning();
                    }
                    continue; // Reacquire the NPC after healing.
                }
                previous = npc.index;
                const before = held();
                // An acknowledged attempt can pay during the existing post-result wait.
                // Keep the SDK response unchanged alongside independent observations.
                const attempt = rogueSample();
                const result = await bot.pickpocketNpc(npc);
                state();
                // The failure message precedes stun damage. Heroes have a longer cooldown.
                if (result.reason === 'stunned') await sdk.waitForTicks(pocketCooldown(result, npc.name, state().tick));
                else if (held() === before) await sdk.waitForTicks(result.success ? 1 : 8);
                const after = held();
                auditEvent('check', 'quest-coin-pickpocket', { ...root, source: pocket.id, tile, npc: npc.id,
                    index: npc.index, before, after, remaining: missing(), result, attempt, observed: rogueSample(),
                    state: auditFrame(state()) });
                if (after > before) misses = 0;
                else misses++;
            }
            if (!missing()) return;
        }
    }

    const room = varrockCoins(ctx, state);
    const repeatable = new Set<string>();
    async function pickup(pile?: typeof piles[number]) {
        state();
        const candidates = (await sdk.scanGroundItems(12)).filter(i => i.id === coins && i.reachable !== false &&
            (pile ? i.x === pile.x && i.z === pile.z : !inTreasureRoom(i.x, i.z))).sort((a, b) => a.distance - b.distance);
        const player = state().player!;
        if (pile && player.level !== 0) throw new Error('Wrong floor for a mapped coin pile.');
        reached ||= !!pile || candidates.length > 0;
        const source = pile?.id ?? 'ground-local';
        if (pile && !inTreasureRoom(pile.x, pile.z)) repeatable.add(source);
        for (const item of candidates) {
            if (!missing()) break;
            const before = held();
            const result = await bot.pickupItem(item);
            if (held() > before && player.level === 0 && piles.some(p => p.x === item.x && p.z === item.z &&
                !inTreasureRoom(p.x, p.z))) repeatable.add(source);
            auditEvent('check', 'quest-coin-pickup', { ...root, source, x: item.x, z: item.z, before, after: held(),
                remaining: missing(), result, state: auditFrame(state()) });
        }
    }

    const sources: Source[] = [
        { id: 'bank', work: () => options.withdrawCoins
            ? options.withdrawCoins(target, Math.max(bank.slots ?? 0, Number(!held())), { observeBank: bank.observeBank })
            : prepareQuestStep(ctx, { ...bank, selectWithdrawals: undefined,
                withdraw: [{ id: coins, name: 'Coins', count: target }] }) },
        ...pockets.map(p => ({ id: p.id, work: async () => {
            try {
                if (p.id === 'watchman' && (inWatchRoom(state().player!) || !pickable(p).length)) {
                    if (onKaramja(ctx)) throw new Error('Requires travel by ship');
                    return await withWatchmen(ctx, () => visit(p));
                }
                await visit(p);
            } finally {
                if (p.id === 'farmer') await leaveField();
            }
        }, blocked: () => {
            if (thieving() < p.level) return 'Requires Thieving ' + p.level;
            if (state().player!.maxHp <= 4) return 'Cannot recover the required HP reserve';
            if (p.id === 'fremennik' && readQuest(ctx, 10115) !== 'complete') return 'Requires The Fremennik Trials';
            if (p.extra && spare() < 1) return 'No room for secondary loot';
            if ((!p.spots.length || onKaramja(ctx)) && !pickable(p).length) {
                if (p.id === 'watchman' && !onKaramja(ctx)) return watchRoomBlocker(ctx);
                return 'No eligible local target';
            }
        } })),
        { id: 'ground-local', work: () => pickup() },
        ...piles.map((p): Source => {
            const island = inTreasureRoom(p.x, p.z);
            return { id: p.id, blocked: () => island !== onKaramja(ctx) ? 'Requires travel by ship'
                : island ? mansionBlock(ctx) : undefined, work: async () => {
                if (island) return mansionPickup(ctx, p, state, () => pickup(p));
                await room.enter();
                await travel(ctx, p.x, p.z, 0);
                const pos = state().player!;
                if (pos.level !== 0 || pos.worldX !== p.x || pos.worldZ !== p.z) throw new Error('Wrong coin tile.');
                await pickup(p);
            } };
        }),
    ];
    const failed = new Map<string, string>();
    const skipped = new Set<string>();
    let source = 'inventory';
    let dryRetries = 0;
    try {
        while (missing()) {
            const before = held(), requested = missing();
            const step = nextRequirement<string, Source>('coins', {
                key: String, met: () => !missing(), sources: () => sources,
                unavailable: (goal, candidate) => {
                    const reason = options.unavailable?.get(candidate.id) ?? failed.get(candidate.id) ??
                        (reserveOrigin && candidate.id !== 'rogue' ? 'Local Rogue opportunity only' : undefined) ??
                        (candidate.id !== 'bank' && spare() < 0 ? 'No space for quest coins and supplies' : candidate.blocked?.());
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
                if (reserveOrigin) return; // The ordinary purchase still resolves any real shortfall at the shop.
                // ObjOps.ts removes static objects using ObjType's default 100-tick respawn.
                // Allow one extra poll for the next state publication. Never keep a shop
                // waiting indefinitely when its pile is contested or the route is lost.
                const groundOnly = options.revisitSources === 'ground';
                if (!options.revisitSources || !reached || (groundOnly && (!repeatable.size || ++dryRetries > 11)))
                    throw new CoinSourcesExhausted(`Still need ${missing()} quest coins. ${[...skipped].join(', ')}`);
                questPhase('quest-coins-waiting', { ...root, requested, failures: Object.fromEntries(failed) }, 'Waiting for quest coins');
                await sdk.waitForTicks(10);
                reached = false;
                if (groundOnly) {
                    // The last mapped trip may now have placed a fresh pile within reach.
                    failed.delete('ground-local');
                    for (const id of repeatable) failed.delete(id);
                } else failed.clear();
                skipped.clear();
                continue;
            }
            source = step.source.id;
            if (!source.startsWith('ground-')) await room.leave();
            if (source !== 'bank') earning();
            const parameters = { ...root, source, before, requested, path: step.path, state: auditFrame(state()) };
            auditEvent('decision', 'requirement-source', parameters);
            let reason: string | undefined;
            try {
                await step.source.work();
            } catch (error) {
                state();
                if (error instanceof BreadReturnError) throw new CoinReturnError(error.message, { cause: error });
                if (error instanceof TaskUpdateAccepted || error instanceof CoinReturnError) throw error;
                reason = String(error);
            }
            const after = held(), acquired = after - before, remaining = missing();
            if (acquired > 0) dryRetries = 0;
            if (remaining) {
                reason ??= acquired > 0 ? 'Partial coin supply' : 'No coins received';
                failed.set(source, reason);
            }
            auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
                ...parameters, after, acquired, remaining, reason, resultState: auditFrame(state()),
                outcome: !remaining ? 'complete' : acquired > 0 ? 'partial' : 'failed',
            });
        }
    } finally {
        await room.leave();
    }
    auditEvent('milestone', 'quest-coins-earned', { target, carried: held(), source });
    auditEvent('milestone', 'requirement-satisfied', { ...root, source, carried: held(), state: auditFrame(state()) });
}
