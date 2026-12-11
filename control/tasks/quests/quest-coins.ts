import { countItems } from '../../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { nextRequirement, type RequirementSource } from '../../requirements';
import { onKaramja } from '../bread-merchants';
import { TaskUpdateAccepted } from '../update-checkpoint';
import { questFood } from './quest-combat';
import { prepareQuestStep, questPhase, readQuest, travel, type QuestContext, type QuestStepSupplies } from './shared';

type Tile = readonly [number, number];
type Pocket = { id: string; level: number; types: number[]; spots: Tile[]; extra?: boolean };
type Source = RequirementSource<string, () => Promise<void>> & { blocked?: () => string | undefined };
export type QuestCoinOptions = {
    revisitSources?: boolean;
    reserveBread?: boolean;
    unavailable?: ReadonlyMap<string, string>;
};

const coins = 995;
// NPC pack IDs and current-level requirements in skill_thieving/configs/pickpocking/pickpocket.dbrow.
// Do not route into the Wilderness or up the quest-gated Watchtower for a coin shortfall.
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
export const questCoinSourceIds = ['bank', ...pockets.map(p => p.id), 'ground-local', ...piles.map(p => p.id)] as const;

export async function ensureQuestCoins(ctx: QuestContext, target: number, bank: QuestStepSupplies = {},
    nearbySpots: readonly Tile[] = [], options: QuestCoinOptions = {}) {
    if (!Number.isSafeInteger(target) || target < 0) throw new Error('Invalid quest coin target.');
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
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
    const pickable = (pocket: Pocket) => sdk.getNearbyNpcs().filter(n => pocket.types.includes(n.id) &&
        n.hp !== 0 && !n.inCombat && n.reachable !== false && n.optionsWithIndex.some(o => /^pickpocket$/i.test(o.text)));
    const thieving = () => sdk.getSkill('Thieving')?.level ?? 0;
    // The caller's slot budget includes the coin stack only when starting without one.
    const reserved = Math.max(0, (bank.slots ?? 0) - Number(!held()));
    const spare = () => 28 - state().inventory.length - Number(!held()) - reserved;
    let reached = false;

    async function visit(pocket: Pocket) {
        const origin = state().player!;
        const distance = ([x, z]: Tile) => Math.max(Math.abs(origin.worldX - x), Math.abs(origin.worldZ - z));
        const spots = pocket.id === 'citizens' ? [...nearbySpots, ...pocket.spots] : [...pocket.spots];
        const route: (Tile | undefined)[] = onKaramja(ctx) ? [] : spots.sort((a, b) => distance(a) - distance(b));
        if (pickable(pocket).length) route.unshift(undefined);
        for (const tile of route) {
            if (tile) {
                try {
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
                    const food = sdk.findInventoryItem(meals);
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
                const result = await bot.pickpocketNpc(npc);
                state();
                // The failure message precedes stun damage. Heroes have a longer cooldown.
                if (result.reason === 'stunned') await sdk.waitForTicks(pocket.id === 'hero' ? 13 : 11);
                else if (held() === before) await sdk.waitForTicks(result.success ? 1 : 8);
                const after = held();
                auditEvent('check', 'quest-coin-pickpocket', { ...root, source: pocket.id, tile, npc: npc.id,
                    index: npc.index, before, after, remaining: missing(), result, state: auditFrame(state()) });
                if (after > before) misses = 0;
                else misses++;
            }
            if (!missing()) return;
        }
    }

    async function pickup(pile?: typeof piles[number]) {
        if (pile) await travel(ctx, pile.x, pile.z, 2);
        state();
        const candidates = (await sdk.scanGroundItems(12)).filter(i => i.id === coins && i.reachable !== false &&
            (!pile || (i.x === pile.x && i.z === pile.z))).sort((a, b) => a.distance - b.distance);
        reached ||= !!pile || candidates.length > 0;
        for (const item of candidates) {
            if (!missing()) break;
            const before = held();
            const result = await bot.pickupItem(item);
            auditEvent('check', 'quest-coin-pickup', { ...root, x: item.x, z: item.z, before, after: held(),
                remaining: missing(), result, state: auditFrame(state()) });
        }
    }

    const sources: Source[] = [
        { id: 'bank', work: () => prepareQuestStep(ctx, { ...bank, selectWithdrawals: undefined,
            withdraw: [{ id: coins, name: 'Coins', count: target }] }) },
        ...pockets.map(p => ({ id: p.id, work: () => visit(p), blocked: () => {
            if (thieving() < p.level) return 'Requires Thieving ' + p.level;
            if (state().player!.maxHp <= 4) return 'Cannot recover the required HP reserve';
            if (p.id === 'fremennik' && readQuest(ctx, 10115) !== 'complete') return 'Requires The Fremennik Trials';
            if ((!p.spots.length || onKaramja(ctx)) && !pickable(p).length) return 'No eligible local target';
            if (p.extra && spare() < 1) return 'No room for secondary loot';
        } })),
        { id: 'ground-local', work: () => pickup() },
        ...piles.map(p => ({ id: p.id, work: () => pickup(p), blocked: () =>
            p.id.startsWith('ground-brimhaven') !== onKaramja(ctx) ? 'Requires travel by ship' : undefined })),
    ];
    const failed = new Map<string, string>();
    const skipped = new Set<string>();
    let source = 'inventory';
    while (missing()) {
        const before = held(), requested = missing();
        const step = nextRequirement<string, Source>('coins', {
            key: String, met: () => !missing(), sources: () => sources,
            unavailable: (goal, candidate) => {
                const reason = options.unavailable?.get(candidate.id) ?? failed.get(candidate.id) ??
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
            if (!options.revisitSources || !reached) throw new Error(`Still need ${missing()} quest coins. ${[...skipped].join(', ')}`);
            questPhase('quest-coins-waiting', { ...root, requested, failures: Object.fromEntries(failed) }, 'Waiting for quest coins');
            await sdk.waitForTicks(10);
            reached = false;
            failed.clear();
            skipped.clear();
            continue;
        }
        source = step.source.id;
        if (source !== 'bank') earning();
        const parameters = { ...root, source, before, requested, path: step.path, state: auditFrame(state()) };
        auditEvent('decision', 'requirement-source', parameters);
        let reason: string | undefined;
        try {
            await step.source.work();
        } catch (error) {
            state();
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = String(error);
        }
        const after = held(), acquired = after - before, remaining = missing();
        if (remaining) {
            reason ??= acquired > 0 ? 'Partial coin supply' : 'No coins received';
            failed.set(source, reason);
        }
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...parameters, after, acquired, remaining, reason, resultState: auditFrame(state()),
            outcome: !remaining ? 'complete' : acquired > 0 ? 'partial' : 'failed',
        });
    }
    auditEvent('milestone', 'quest-coins-earned', { target, carried: held(), source });
    auditEvent('milestone', 'requirement-satisfied', { ...root, source, carried: held(), state: auditFrame(state()) });
}
