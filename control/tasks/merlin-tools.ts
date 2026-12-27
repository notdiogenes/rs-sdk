import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState } from '../../sdk/types';
import { nextRequirement, type RequirementSource } from '../requirements';
import { breadMerchants, onKaramja } from './bread-merchants';
import { gatherWax, merlinHives, merlinsWaxPage } from './merlin-wax';
import { questFood } from './quests/quest-combat';
import { ensureQuestCoins } from './quests/quest-world-supplies';
import { changeFloor, prepareQuestStep, questPhase, travel, walk,
    type QuestBankVisit, type QuestContext, type QuestStepSupplies } from './quests/shared';
import { buyTool } from './tool-shop';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

export { nearMerlinsBeehives, merlinsWaxPage } from './merlin-wax';

const names = { 28: 'Insect repellent', 30: 'Bucket of wax', 590: 'Tinderbox', 1925: 'Bucket' };
type Tool = keyof typeof names;
type Tile = readonly [number, number];
type Shop = { id: string; tile: Tile; npc: RegExp; eligible?: (ctx: QuestContext) => boolean };
type Pickup = { id: string; tile: Tile; approach?: Tile; manor?: boolean };
type Hive = { id: string; hive: typeof merlinHives[number] };
type Route = Shop | Pickup | Hive;
type Source = RequirementSource<Tool, () => Promise<number | void>> & { blocked?: () => string | undefined };
export type MerlinToolOptions = Pick<QuestStepSupplies, 'bank' | 'keep' | 'observeBank' | 'beforeBank'> & {
    target?: number;
    unavailable?: ReadonlyMap<string, string>;
    coinSpots?: readonly Tile[];
    stock?: () => ReadonlyMap<number, number> | undefined;
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
    withdrawTool?: (items: readonly { id: number; name: string; count: number }[],
        slots: number, any?: boolean, visit?: QuestBankVisit) => Promise<void>;
};

const store = (id: string, tile: Tile, npc = /^Shop (?:keeper|assistant)$/i): Shop => ({ id, tile, npc });
const arhein = store('arhein', [2803, 3430], /^Arhein$/i);
const khazard = store('khazard', [2641, 3171], /^Shop keeper$/i);
const lumbridge = store('lumbridge', [3211, 3246]);
const otherStores: Shop[] = [
    store('falador', [2957, 3386]), store('rimmington', [2947, 3216]), store('varrock', [3218, 3415]),
    store('edgeville', [3080, 3511]), store('alkharid', [3316, 3184]), store('burthorpe', [2928, 3546], /^Wistan$/i),
    { ...store('karamja', [2902, 3146]), eligible: onKaramja },
    ...breadMerchants.filter(shop => shop.id === 'chadwell' || shop.id === 'sigmund'),
];
const routes: Record<Tool, Route[]> = {
    590: [
        arhein, store('ardougne', [2613, 3295], /^(?:Aemad|Kortan)$/i), khazard, lumbridge,
        ...otherStores, store('yanille', [2566, 3098], /^Frenita$/i),
        ...breadMerchants.filter(shop => shop.id === 'jiminua' || shop.id === 'obli'),
        { id: 'tinderbox-ground', tile: [3112, 3369], manor: true },
    ],
    1925: [
        { id: 'catherby', tile: [2766, 3441] }, arhein, khazard, lumbridge,
        { id: 'lumbridge-ground', tile: [3225, 3294], approach: [3225, 3293] },
        { id: 'alkharid-ground', tile: [3307, 3195] },
        ...otherStores,
        { id: 'ardougne-ground', tile: [2616, 3255] }, { id: 'manor-ground', tile: [3121, 3359] },
        { id: 'farm-west', tile: [3020, 3291] }, { id: 'farm-east', tile: [3026, 3289] },
    ],
    28: [{ id: 'repellent-spawn', tile: [2807, 3450], approach: [2806, 3451] }],
    30: merlinHives.map(hive => ({ id: 'hive-' + hive.join('-'), hive })),
};

export const merlinToolSources = (id: Tool) => ['bank', ...routes[id].map(route => route.id)];

async function pickup(ctx: QuestContext, route: Pickup, itemId: Tool, current: () => BotWorldState) {
    const { sdk, bot } = ctx;
    const [x, z] = route.tile;
    const floor = () => current().player!.level;
    if (route.manor) await travel(ctx, 3108, 3363, 2);
    try {
        if (route.manor) {
            // The manor has two separate staircases. Verify both crossings before scanning.
            await changeFloor(ctx, 'up', 3108, 3363);
            if (floor() !== 1) throw new Error('Could not reach the first manor floor.');
            await walk(ctx, 3104, 3362, 2);
            await changeFloor(ctx, 'up', 3104, 3362, 1);
            await walk(ctx, x, z, 2);
        } else {
            await travel(ctx, ...(route.approach ?? route.tile), route.approach || route.id === 'catherby' ? 0 : 2);
        }
        if (floor() !== (route.manor ? 2 : 0)) throw new Error('Wrong floor for ' + route.id);
        const item = (await sdk.scanGroundItems(6)).find(row => row.id === itemId && row.x === x && row.z === z);
        if (!item) throw new Error('Spawn unavailable at ' + [x, z]);
        const before = countItems(current().inventory, itemId);
        const result = await bot.pickupItem(item);
        const received = countItems(current().inventory, itemId) > before;
        auditEvent(received ? 'milestone' : 'setback', received ? 'quest-ground-item-picked' : 'quest-ground-item-failed',
            { source: route.id, id: itemId, item: names[itemId], x, z, message: result.message });
        if (!received) throw new Error(result.message || 'Pickup produced no change');
    } finally {
        if (route.manor) {
            if (floor() === 2) await changeFloor(ctx, 'down', 3105, 3363);
            if (floor() === 1) {
                await walk(ctx, 3108, 3364, 3);
                await changeFloor(ctx, 'down', 3108, 3364, 1);
            }
        }
    }
}

/** The same ranked goal serves the initial loadout, lost tools and each input to a wax exchange. */
export async function ensureMerlinTool(ctx: QuestContext, goal: Tool, options: MerlinToolOptions = {}) {
    const { sdk } = ctx;
    const target = options.target ?? 1;
    if (!Number.isSafeInteger(target) || target < 1 || target > 28) throw new Error('Invalid tool target.');
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Tool acquisition requires fresh state from the same living player.');
        }
        return s;
    }
    const count = (id: number) => countItems(current().inventory, id);
    const required = (id: Tool) => id === goal ? target : 1;
    const missing = (id: Tool) => Math.max(0, required(id) - count(id));
    const keep = new RegExp([options.keep?.source, questFood.source, '^(?:Coins|Bread|Bucket|Bucket of wax|Insect repellent|Tinderbox)$']
        .filter(Boolean).join('|'), 'i');
    let stock = options.stock?.();
    const bank: QuestStepSupplies = {
        bank: options.bank ?? 'nearest', keep, beforeBank: options.beforeBank,
        observeBank(items) {
            stock = new Map(items.map(item => [item.id, item.count]));
            options.observeBank?.(items);
        },
    };
    const withdraw = async (id: Tool) => {
        const items = [{ id, name: names[id], count: required(id) }];
        if (options.withdrawTool) return options.withdrawTool(items, missing(id), false, { observeBank: bank.observeBank });
        await prepareQuestStep(ctx, { ...bank, slots: missing(id), withdraw: items });
    };

    let dry = false;
    async function fund(cost: number) {
        try {
            await ensureQuestCoins(ctx, cost, { ...bank, slots: 1 + Number(!count(995)) },
                options.coinSpots ?? [[2803, 3431]], { reserveBread: true });
        } catch (error) {
            dry = true;
            throw error;
        }
    }
    function sources(id: Tool): Source[] {
        return [
            { id: 'bank', blocked: () => stock && !stock.get(id) ? 'Observed empty bank stock'
                : id === 30 && merlinsWaxPage(current()) ? 'Resume the active hive exchange' : undefined,
                work: () => withdraw(id) },
            ...routes[id].map((route): Source => {
                if ('hive' in route) return { id: route.id, requires: [28, 1925],
                    work: async () => { await gatherWax(ctx, route.hive, current); } };
                if ('npc' in route) return { id: route.id,
                    blocked: () => route.eligible && !route.eligible(ctx) ? 'Shop access unavailable'
                        : dry && !count(995) ? 'Coin sources exhausted on this pass' : undefined,
                    work: () => buyTool(ctx, { ...route, itemId: id }, () => missing(id), dry ? undefined : fund) };
                return { id: route.id, work: () => pickup(ctx, route, id, current) };
            }),
        ];
    }

    const failed = new Map<string, string>(), skipped = new Set<string>();
    const reasons = new Map<string, string>();
    let source = 'inventory';
    while (missing(goal)) {
        const step = nextRequirement<Tool, Source>(goal, {
            key: String, met: id => !missing(id), sources,
            unavailable(id, candidate) {
                const key = id + ':' + candidate.id;
                const reason = options.unavailable?.get(key) ?? options.unavailable?.get(candidate.id) ??
                    failed.get(key) ?? candidate.blocked?.();
                if (reason === undefined) return false;
                reasons.set(key, reason);
                return true;
            },
            onSkip(path, why) {
                const { goal: id, source } = path.at(-1)!;
                const key = id + ':' + source;
                if (skipped.has(key)) return;
                skipped.add(key);
                auditEvent('decision', 'requirement-source-skipped', { goal, itemId: id, source, path,
                    reason: reasons.get(key) ?? why, target: required(id), before: count(id), requested: missing(id),
                    state: auditFrame(current()) });
            },
        });
        if (!step) {
            if (!failed.size) throw new Error('No eligible source for ' + names[goal] + ': ' + [...skipped].join(', '));
            questPhase('tool-waiting', { goal, requested: missing(goal), failures: Object.fromEntries(failed) },
                'Waiting for ' + names[goal]);
            await options.checkpoint?.();
            await sdk.waitForTicks(10);
            failed.clear();
            skipped.clear();
            dry = false;
            continue;
        }
        const { goal: id, source: candidate, path } = step;
        if (candidate.id !== 'bank') await options.beforeTravel?.();
        if (!missing(id) || !missing(goal)) continue;
        if (current().inventory.length === 28 && candidate.id !== 'bank' && id !== 30) {
            await prepareQuestStep(ctx, { ...bank, slots: 1 });
        }
        const before = count(id), requested = missing(id), empty = count(1925);
        const event = { goal, itemId: id, source: candidate.id, path, target: required(id), before, requested,
            state: auditFrame(current()) };
        questPhase('tool-acquisition', event, 'Obtaining ' + names[id] + ' from ' + candidate.id);
        auditEvent('decision', 'requirement-source', event);
        let reason: string | undefined, coinsSpent = 0;
        try {
            coinsSpent = await candidate.work() ?? 0;
        } catch (error) {
            current();
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = String(error);
        }
        await sdk.waitForTicks(1);
        const after = count(id), acquired = after - before, remaining = missing(id);
        if (candidate.id.startsWith('hive-') && acquired > 0 && (acquired !== 1 || count(1925) !== empty - 1)) {
            throw new Error('Wax appeared without the exact empty bucket exchange.');
        }
        if (candidate.id === 'tinderbox-ground' && current().player!.level !== 0) {
            throw new Error('Could not leave the upper floor of Draynor Manor.');
        }
        if (remaining && (acquired <= 0 || reason || candidate.id === 'bank')) {
            reason ??= acquired > 0 ? 'Partial bank fill' : 'No matching item received';
            failed.set(id + ':' + candidate.id, reason);
        }
        auditEvent(acquired > 0 ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...event, after, acquired, remaining, reason, coinsSpent, resultState: auditFrame(current()),
            outcome: !remaining ? 'complete' : acquired > 0 ? 'partial' : 'failed',
        });
        if (id === goal && acquired > 0) source = candidate.id;
        if (missing(goal)) await options.checkpoint?.();
    }
    auditEvent('milestone', 'requirement-satisfied', { goal, itemId: goal, source, target,
        carried: count(goal), state: auditFrame(current()) });
    return { source, state: current() };
}
