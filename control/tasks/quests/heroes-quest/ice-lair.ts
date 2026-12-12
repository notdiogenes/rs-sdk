import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { enterable, planRoute } from '../../../../sdk/navgrid/index';
import { PRAYER_INDICES, PRAYER_LEVELS, type BotWorldState, type PlayerState } from '../../../../sdk/types';
import { mealCount } from '../../food';
import { eligibleMiningPickaxes } from '../../supply-requirements';
import { questPhase, type QuestContext } from '../shared';
import { freshHeroesState, visibleHeroesPlayer } from './state';

type Tile = { x: number; z: number };
type Ladder = Tile & { id: 1759 | 1755; option: string; landing: Tile; next: number };
type Leg = { stand: Tile; ladder?: Ladder };
const melee = PRAYER_INDICES.protect_from_melee;

// m44_54 and m44_154. All three 1759 ladders face east (forceapproach).
// ladders.rs2 offsets the player's tile, so use the east face for 1755 too.
function passage(id: Ladder['id'], x: number, z: number, next: number): Leg {
    const stand = { x: x + 1, z };
    const landing = { x: stand.x, z: z + (id === 1759 ? 6400 : -6400) };
    return { stand, ladder: { x, z, id, option: id === 1759 ? 'climb-down' : 'climb-up', landing, next } };
}
const route: Leg[] = [
    passage(1759, 2848, 3513, 1), passage(1755, 2824, 9907, 2),
    passage(1759, 2827, 3510, 3), passage(1755, 2857, 9917, 4),
    passage(1759, 2859, 3519, 5),
    { stand: { x: 2866, z: 9954 } }, // Two tiles south of the Queen's spawn in m44_155.
];
// The other three down ladders on the first two ledges enter separate
// tunnels. Leave by their matching up ladders before rejoining the route.
const branches = [passage(1755, 2845, 9916, 0), passage(1755, 2848, 9919, 0), passage(1755, 2823, 9913, 2)];
const at = (p: PlayerState, t: Tile) => p.level === 0 && p.worldX === t.x && p.worldZ === t.z;

function path(p: PlayerState, leg: Leg) {
    const { worldX: x, worldZ: z, level } = p;
    if (level !== 0 || x < 2816 || x >= 2944 ||
        !((z >= 3456 && z < 3520) || (z >= 9856 && z < 9984)) || !enterable(0, x, z)) return;
    return planRoute(x, z, leg.stand.x, leg.stand.z, { level, arrive: 0, maxExpansions: 4096 });
}

// The long tunnel winds around the Queen's chamber. Nearby coordinates alone
// cannot identify the next ladder. A wrong branch has its own return leg.
function locate(p: PlayerState) {
    return [...route, ...branches].find(leg => path(p, leg));
}

export function heroesIceLairStep(s: BotWorldState | null | undefined) {
    if (!visibleHeroesPlayer(s)) return;
    const leg = locate(s.player);
    if (leg) return { stand: leg.stand, ladder: leg.ladder, returning: branches.includes(leg) };
}

function requireKit(s: BotWorldState & { player: PlayerState }) {
    const has = (id: number) => countItems(s.inventory, id) + countItems(s.equipment, id);
    if (has(1580) || has(1583)) throw new Error('Check existing ice gloves or fire feather before entering the lair.');
    const mining = s.skills.find(skill => skill.name === 'Mining')?.level ?? 0;
    const pickaxe = eligibleMiningPickaxes(s).find(p => countItems(s.inventory, p.id) ||
        s.equipment.some(i => i.id === p.id && i.slot === 3))?.id;
    const meals = mealCount(s.inventory), freeSlots = 28 - s.inventory.length;
    const { prayerLevel, prayerPoints: prayer, activePrayers } = s.prayers;
    if (!pickaxe || mining < 50 || freeSlots < 1 || meals < 8 || s.player.hp <= s.player.maxHp * 0.7 ||
        prayerLevel < PRAYER_LEVELS[melee]! || prayer <= 0) throw new Error('Incomplete ice kit in the Heroes’ ice lair.');
    return { mining, pickaxe, meals, freeSlots, prayer, protected: !!activePrayers[melee] };
}

// Run in the existing controller's life scope. It owns death recovery and
// must reconcile the journal and supplies again after any life change.
export async function traverseHeroesIceLair(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const entry = await freshHeroesState(ctx);
    const { lifeId } = entry.player;
    const { pickaxe } = requireKit(entry);
    const carried = [...entry.inventory, ...entry.equipment];
    const starting = new Map(carried.map(i => [i.id, countItems(carried, i.id)]));
    const observe = () => executionWait<void>(resolve => sdk.onStateUpdate(() => resolve()));
    const blocked = (s: BotWorldState) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen ||
        s.modalInterface !== -1 || sdk.isBankOpen();
    async function check() {
        const s = await freshHeroesState(ctx);
        throwIfExecutionAborted();
        if (s.player.lifeId !== lifeId) throw new Error('Life changed in the Heroes’ ice lair.');
        if (s.questJournal?.[7363] !== 'in-progress' || s.questPoints !== entry.questPoints)
            throw new Error('Heroes’ Quest changed in the ice lair.');
        if (s.player.level !== 0) throw new Error('Wrong plane in the Heroes’ ice lair.');
        const kit = requireKit(s);
        if (kit.pickaxe !== pickaxe) throw new Error('Lost the ice lair pickaxe.');
        const current = [...s.inventory, ...s.equipment];
        for (const [id, count] of starting) {
            if (countItems(current, id) < count) throw new Error('Lost item ' + id + ' in the Heroes’ ice lair.');
        }
        return { s, kit };
    }
    const start = await check();
    let leg = locate(start.s.player);
    if (!leg) throw new Error('Unknown Heroes’ ice lair approach or tunnel.');
    questPhase('heroes-ice-lair', { lifeId, leg, state: auditState(start.s) }, 'Tracing the Ice Queen’s tunnels');
    let pending: number | undefined;
    let activated = false;
    for (;;) {
        const { s, kit } = await check();
        const p = s.player;
        const ladder: Ladder | undefined = leg.ladder;
        const stand: Tile = leg.stand;
        if (pending !== undefined && ladder) {
            if (at(p, ladder.landing)) {
                if (s.tick <= pending) {
                    await observe();
                    continue;
                }
                auditEvent('check', 'heroes-ice-lair-landing', { lifeId, ladder, tick: s.tick, state: auditState(s) });
                leg = route[ladder.next]!;
                pending = undefined;
                continue;
            }
            if (!at(p, stand)) throw new Error('Unexpected Heroes’ ice lair ladder landing.');
            // A lost dispatch acknowledgement can precede the actual teleport.
            // Wait for a fresh stationary observation before considering a rescan.
            if (s.tick < pending + 6 || p.animId >= 0) {
                await observe();
                continue;
            }
        }
        const walk = path(p, leg);
        if (!walk) throw new Error('Wrong tunnel in the Heroes’ ice lair.');
        if (sdk.getStateAge() >= 2000) continue;
        if (blocked(s)) {
            await bot.closeInterface();
            if (blocked((await check()).s)) await observe();
            continue;
        }
        // Conserve points between fights on the long middle passage. Leave
        // protection active into the Queen encounter, including a saved resume.
        const protect = !ladder || ladder.next === 5 || p.combat.inCombat;
        if ((protect && !kit.protected) || (!protect && activated && kit.protected)) {
            if (protect) await bot.activatePrayer(melee);
            else await bot.deactivatePrayer(melee);
            const after = await check();
            auditEvent('check', 'heroes-ice-lair-protection', { tick: after.s.tick, protect, ...after.kit });
            if (after.kit.protected !== protect) throw new Error('Unconfirmed Protect from Melee in the ice lair.');
            activated = protect;
            continue;
        }
        if (!at(p, stand)) {
            // Stay on the verified walking component. Recheck the kit and the
            // remaining path during the long loop around the Queen's chamber.
            const target = walk.waypoints[Math.min(12, walk.waypoints.length - 1)]!;
            const moved = await bot.walkTo(target.x, target.z, 0);
            const after = (await check()).s;
            auditEvent('check', 'heroes-ice-lair-walk', { lifeId, target, success: moved.success, state: auditState(after) });
            if (!at(after.player, target)) await observe();
            continue;
        }
        if (!ladder) {
            const result = { next: 'ice-gloves', tick: s.tick, lifeId, ...kit,
                position: { x: p.worldX, z: p.worldZ, level: p.level } } as const;
            auditEvent('milestone', 'heroes-ice-lair-ready', { ...result, state: auditState(s) });
            return result;
        }
        const loc = (await sdk.scanNearbyLocs(4)).find(l => l.level === 0 && l.x === ladder.x && l.z === ladder.z &&
            l.id === ladder.id && l.reachable !== false &&
            l.optionsWithIndex.some(o => o.opIndex === 1 && o.text.toLowerCase() === ladder.option));
        // A scan from a disconnected client must not survive a reconnect.
        if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
        const before = await check();
        if (!at(before.s.player, stand) || blocked(before.s) ||
            (pending !== undefined && before.s.player.animId >= 0) ||
            ((ladder.next === 5 || before.s.player.combat.inCombat) && !before.kit.protected)) continue;
        if (!loc) {
            auditEvent('setback', 'heroes-ice-lair-rescan', { ladder, tick: before.s.tick, lifeId });
            await observe();
            continue;
        }
        if (pending !== undefined) auditEvent('setback', 'heroes-ice-lair-retry',
            { ladder, tick: before.s.tick, lifeId, previous: pending });
        pending = before.s.tick;
        const sent = await sdk.sendInteractLoc(loc.x, loc.z, loc.id, 1);
        auditEvent('check', 'heroes-ice-lair-ladder', { lifeId, ladder, stand, optionIndex: 1,
            tick: pending, success: sent.success, state: auditState(before.s) });
    }
}
