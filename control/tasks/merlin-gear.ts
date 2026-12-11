import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { nextRequirement, type RequirementSource } from '../requirements';
import { canSmithMace, ensureSmithMace, smithMaceBar } from './merlin-smith';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood } from './quests/quest-combat';
import { ensureQuestCoins } from './quests/quest-world-supplies';
import { prepareQuestStep, questPhase, travel, walk, type QuestBankVisit, type QuestContext, type QuestStepSupplies } from './quests/shared';
import { buyTool } from './tool-shop';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

export const merlinMaces = [
    { id: 1430, name: 'Adamant mace', level: 30, metal: 'adamant' },
    { id: 1424, name: 'Steel mace', level: 5, metal: 'steel' },
    { id: 1420, name: 'Iron mace', level: 1, metal: 'iron' },
] as const;
type Mace = typeof merlinMaces[number];
const [, steel, iron] = merlinMaces;
const cheapestFirst = [...merlinMaces].reverse();
const meals = new RegExp(`(?!bread$)${questFood.source}`, 'i');

export function eligibleMerlinMaces({ sdk }: QuestContext) {
    // levelrequire_attack uses stat_base, regardless of temporary boosts.
    const level = sdk.getSkill('Attack')?.baseLevel ?? 1;
    return merlinMaces.filter(item => item.level <= level);
}

const worn = ({ sdk }: QuestContext) => sdk.getEquipment().find(item =>
    item.slot === 3 && merlinMaces.some(mace => mace.id === item.id));
export const hasMerlinGear = (ctx: QuestContext) => !!worn(ctx);

export type MerlinGearOptions = Pick<QuestStepSupplies, 'bank' | 'keep' | 'observeBank' | 'beforeBank'> & {
    beforeTravel?: () => Promise<void>;
    unavailable?: ReadonlyMap<string, string>;
    checkpoint?: TaskCheckpoint;
    coinSpots?: readonly (readonly [number, number])[];
    stock?: () => ReadonlyMap<number, number> | undefined;
    withdrawMace?: (items: readonly { id: number; name: string; count: number }[],
        slots: number, any: boolean, visit: QuestBankVisit) => Promise<void>;
};

const drops = [
    { id: 'barbarian', item: iron, npc: [12, 17], x: 3078, z: 3436,
        name: 'Barbarian', hitpoints: 14, incomingHit: 2, minimumFood: 1, meleeLevel: 5 },
    { id: 'black-knight', item: steel, npc: [178], x: 3101, z: 3220,
        name: 'Black Knight', hitpoints: 42, incomingHit: 4, minimumFood: 1, meleeLevel: 30 },
] as const;
type Encounter = typeof drops[number];
const pickups = [['ardougne', 2675, 3299], ['edgeville', 3111, 3517]] as const;

export function merlinGearSources() {
    return ['carried', 'bank', ...cheapestFirst.map(item => 'flynn-' + item.metal),
        ...pickups.map(([id]) => id), ...drops.map(encounter => encounter.id),
        ...cheapestFirst.map(item => 'smith-' + item.metal)];
}

function dropPlan(ctx: QuestContext, encounter: Encounter) {
    const player = ctx.sdk.getState()?.player;
    if (!player || player.combat.inCombat || player.hp <= encounter.incomingHit * 2 + 2) {
        throw new Error('Insufficient health reserve or already engaged');
    }
    return planQuestFight(ctx, encounter, { meals });
}

type Source = RequirementSource<string, () => Promise<void>> & {
    item?: Mace;
    blocked?: () => string | undefined;
};

/** Replan from the equipped slot. A purchase or pickup alone never completes this goal. */
export async function ensureMerlinGear(ctx: QuestContext, options: MerlinGearOptions = {}) {
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function state() {
        throwIfExecutionAborted();
        const current = sdk.getState();
        if (!current?.inGame || !current.player || current.player.isDead || current.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Gear acquisition requires fresh state from the same living player.');
        }
        return current;
    }
    const count = (id: number) => countItems(state().inventory, id);
    const rejected = new Set<number>();
    const eligible = () => eligibleMerlinMaces(ctx).filter(item => !rejected.has(item.id));
    const carried = () => eligible().find(item => count(item.id));
    const keep = new RegExp([options.keep?.source, questFood.source, '^(?:Coins|.* mace|Bucket of wax)$'].filter(Boolean).join('|'), 'i');
    let stock = options.stock?.();
    const observeBank: NonNullable<QuestBankVisit['observeBank']> = items => {
        stock = new Map(items.map(item => [item.id, item.count]));
        options.observeBank?.(items);
    };
    const bank = { bank: options.bank ?? 'nearest', keep, observeBank, beforeBank: options.beforeBank };
    async function withdraw() {
        const items = eligible().map(({ id, name }) => ({ id, name, count: 1 }));
        if (options.withdrawMace) return options.withdrawMace(items, 1, true, { observeBank });
        await prepareQuestStep(ctx, { ...bank, slots: 1, withdraw: items, withdrawAny: true });
    }

    let coinsSpent = 0;
    async function buy(item: Mace) {
        const fund = (price: number) => ensureQuestCoins(ctx, price, { ...bank, slots: 1 + Number(!count(995)) },
            options.coinSpots ?? [[2803, 3431]], { reserveBread: true });
        // Only pay for alternatives out of available funds. Free pickups are next.
        coinsSpent += await buyTool(ctx, {
            id: 'flynn-' + item.metal, npc: /^Flynn$/i, tile: [2951, 3386], itemId: item.id,
        }, () => Number(!carried() && !hasMerlinGear(ctx)), item === iron ? fund : undefined);
    }

    async function take(item: Mace, x: number, z: number, radius: number) {
        const entry = (await sdk.scanGroundItems(radius)).find(i => i.id === item.id && i.x === x && i.z === z);
        state();
        if (!entry) throw new Error('No matching ground item at ' + [x, z]);
        const before = count(item.id);
        const result = await bot.pickupItem(entry);
        const acquired = count(item.id) - before;
        auditEvent(acquired ? 'milestone' : 'setback', acquired ? 'quest-ground-item-picked' : 'quest-ground-item-failed',
            { source, id: item.id, item: item.name, x, z, acquired, reason: result.reason, message: result.message });
        if (!acquired) throw new Error(result.reason ?? result.message);
    }
    const inArdougneRoom = () => {
        const p = state().player!;
        return p.level === 0 && p.worldX >= 2673 && p.worldX <= 2675 && p.worldZ >= 3299 && p.worldZ <= 3303;
    };
    async function crossArdougneDoor(enter: boolean) {
        // Door 2551 is on the south side of the alley. The other door leads to a different house.
        const x = 2674, z = 3304;
        for (let attempt = 1; attempt <= 4 && inArdougneRoom() !== enter; attempt++) {
            await travel(ctx, x, enter ? z : z - 1, 0);
            const door = (await sdk.scanNearbyLocs(4)).find(loc =>
                loc.x === x && loc.z === z && loc.id === 2551 && loc.level === 0);
            if (!door) {
                await sdk.waitForTicks(2);
                continue;
            }
            const result = await sdk.sendInteractLoc(x, z, door.id, enter ? 2 : 1);
            for (let tick = 0; tick < 6 && inArdougneRoom() !== enter; tick++) await sdk.waitForTicks(1);
            auditEvent('check', 'merlin-gear-door', { enter, attempt, crossed: inArdougneRoom() === enter,
                reason: result.reason, state: auditFrame(state()) });
        }
        if (inArdougneRoom() !== enter) throw new Error('Could not cross the Ardougne door.');
    }
    const spawn = (id: string, x: number, z: number): Source => ({
        id, item: iron,
        blocked: () => id === 'ardougne' && !inArdougneRoom() && (sdk.getSkill('Thieving')?.level ?? 1) < 16
            ? 'Requires Thieving 16 for the Ardougne door' : undefined,
        work: async () => {
            const house = id === 'ardougne';
            if (house) await crossArdougneDoor(true);
            try {
                // An adjacent tile can be on the other side of the building wall.
                await travel(ctx, x, z, 0);
                await take(iron, x, z, 5);
            } finally {
                if (house && inArdougneRoom()) await crossArdougneDoor(false);
            }
        },
    });
    async function collectDrop(encounter: Encounter) {
        const { x, z, npc, item } = encounter;
        await travel(ctx, x, z, 3);
        await sdk.waitForTicks(1);
        const target = npc.map(id => availableQuestTarget(state(), id))
            .find(n => n?.optionsWithIndex.some(o => /^attack$/i.test(o.text)));
        if (!target) throw new Error('No available ' + encounter.name);
        auditEvent('decision', 'merlin-gear-drop-target', { source: encounter.id, npc: target.id,
            index: target.index, itemId: item.id, state: auditFrame(state()) });
        let last = target;
        await fightQuestNpc(ctx, target, encounter, dropPlan(ctx, encounter), {
            meals, retreat: () => walk(ctx, x, z + 12),
            won: () => {
                last = state().nearbyNpcs.find(n => n.id === target.id && n.index === target.index) ?? last;
                return last.hp === 0;
            },
        });
        await sdk.waitForTicks(5);
        state();
        await take(item, last.tileX ?? last.x, last.tileZ ?? last.z, 15);
    }

    function barPriority(item: Mace) {
        const bar = smithMaceBar(item.id);
        return count(bar) ? 2 : stock?.get(bar) ? 1 : 0;
    }
    const sources = (): Source[] => [
        { id: 'carried', blocked: () => carried() ? undefined : 'No eligible carried mace', work: async () => {} },
        { id: 'bank', blocked: () => stock && !eligible().some(item => stock?.get(item.id)) ? 'No eligible bank stock' : undefined,
            work: withdraw },
        ...cheapestFirst.map(item => ({ id: 'flynn-' + item.metal, item, work: () => buy(item) })),
        ...pickups.map(([id, x, z]) => spawn(id, x, z)),
        ...drops.map(encounter => ({
            id: encounter.id, item: encounter.item, work: () => collectDrop(encounter),
            blocked: () => {
                try { dropPlan(ctx, encounter); }
                catch (error) { return String(error); }
            },
        })),
        ...[...cheapestFirst].sort((a, b) => barPriority(b) - barPriority(a)).map(item => ({
            id: 'smith-' + item.metal, item,
            blocked: () => canSmithMace(ctx, item.id) ? undefined : 'Insufficient Smithing level',
            work: () => ensureSmithMace(ctx, item.id, { ...options, keep, stock: () => stock, observeBank }),
        })),
    ];

    const failed = new Map<string, string>();
    const skipped = new Set<string>();
    const root = { goal: 'mace', target: 1 };
    let source = 'equipped';
    state();
    while (!hasMerlinGear(ctx)) {
        state();
        const step = nextRequirement<string, Source>(root.goal, {
            key: String, met: () => hasMerlinGear(ctx), sources,
            unavailable: (goal, candidate) => {
                // A combined bank visit can already have moved the eligible item to
                // the backpack. Always consume that copy before considering providers.
                const disabled = candidate.id === 'carried' && carried() ? undefined : options.unavailable?.get(candidate.id);
                const reason = disabled ?? failed.get(candidate.id) ??
                    (candidate.item && !eligible().includes(candidate.item) ? 'Ineligible or rejected item' : candidate.blocked?.());
                if (reason === undefined) return false;
                const signature = candidate.id + ': ' + reason;
                if (!skipped.has(signature)) {
                    skipped.add(signature);
                    auditEvent('decision', 'requirement-source-skipped', { ...root, source: candidate.id, reason,
                        path: [{ goal, source: candidate.id }], state: auditFrame(state()) });
                }
                return true;
            },
        });
        if (!step) {
            if (!failed.size && !rejected.size) throw new Error('No eligible mace source. ' + [...skipped].join(', '));
            questPhase('mace-waiting', { ...root, failures: Object.fromEntries(failed) }, 'Waiting for gear supplies');
            await sdk.waitForTicks(10);
            failed.clear();
            rejected.clear();
            skipped.clear();
            continue;
        }
        source = step.source.id;
        const parameters = { ...root, source, path: step.path, before: 0, requested: 1, state: auditFrame(state()),
            inventory: state().inventory.map(({ id, count }) => ({ id, count })) };
        auditEvent('decision', 'requirement-source', parameters);
        let reason: string | undefined;
        let attempted: Mace | undefined;
        try {
            if (source !== 'carried' && source !== 'bank') {
                await options.beforeTravel?.();
                if (state().inventory.length >= 28) await prepareQuestStep(ctx, { ...bank, slots: 1 });
            }
            if (!carried() && !hasMerlinGear(ctx)) await step.source.work();
            state();
            const item = carried();
            if (item && !hasMerlinGear(ctx)) {
                attempted = item;
                const entry = state().inventory.find(i => i.id === item.id)!;
                const result = await bot.equipItem(entry);
                await sdk.waitForTicks(1);
                auditEvent('check', 'merlin-gear-equipped', { source, itemId: item.id,
                    equipped: worn(ctx)?.id, message: result.message, state: auditFrame(state()) });
                if (!hasMerlinGear(ctx)) {
                    throw new Error('Equip rejected for ' + item.id + ': ' + result.message);
                }
            }
        } catch (error) {
            state();
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = String(error);
        }
        const after = Number(hasMerlinGear(ctx)), remaining = 1 - after;
        if (remaining) {
            reason ??= 'No qualifying item in slot 3';
            if (attempted) rejected.add(attempted.id);
            // A failed equip leaves other carried or banked variants eligible, but must
            // never send another request for the same variant this pass.
            const retryVariant = attempted && (source === 'carried' || source === 'bank') && eligible().length;
            if (!retryVariant) failed.set(source, reason);
        }
        auditEvent(after ? 'milestone' : 'setback', 'requirement-source-outcome', {
            ...parameters, itemId: worn(ctx)?.id ?? attempted?.id ?? step.source.item?.id, after, acquired: after, remaining, reason,
            outcome: remaining ? 'failed' : 'complete', resultState: auditFrame(state()), coinsSpent,
            resultInventory: state().inventory.map(({ id, count }) => ({ id, count })),
        });
        if (remaining) await options.checkpoint?.();
    }
    const result = { source, itemId: worn(ctx)!.id, coinsSpent };
    auditEvent('milestone', 'requirement-satisfied', { ...root, ...result, state: auditFrame(state()) });
    return result;
}
