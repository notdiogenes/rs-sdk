import { join } from 'node:path';
import { executionContext } from '../sdk/execution-context';
import { requestPathfinding } from '../sdk/pathfinding-transport';
import { requestToolkitRoute } from '../sdk/navgrid/planner-client';
import { travelCapabilities } from '../sdk/navgrid/travel-capabilities';
import { canSlash, coinsForTransportRoute, objTables, type TransportCaps, type TransportReq } from '../sdk/navgrid/requirements';
import type { Leg } from '../sdk/navgrid/levels';
import type { BotWorldState, PlayerState, QuestJournal } from '../sdk/types';
import { nonJewelleryTeleports } from '../sdk/travel-supplies';
import type { TravelTile } from '../sdk/travel-route';
import transports from '../sdk/navgrid/transports.json';
import { travelAtlas } from './dashboard-travel-map';

type Gear = { availability: string; items: { id: number; count: number; name: string }[] };
export type TravelReading = {
    from: TravelTile | null;
    pack?: Gear;
    worn?: Gear;
    levels?: Record<string, number>;
    journal?: QuestJournal;
    spellbook?: PlayerState['spellbook'];
};

const items: Record<number, string> = { 772: 'Dramen staff', 954: 'Rope', 975: 'Machete', 1590: 'Dusty key', 3105: 'Climbing boots' };
// Journal component IDs distinguish an unreported quest from a red entry.
const quests: Record<string, [number, string]> = {
    biohazard: [7352, 'Biohazard'], dragon: [7383, 'Dragon Slayer'], druidspirit: [8137, 'Nature Spirit'],
    grandtree: [7361, 'The Grand Tree'], itwatchtower: [7349, 'Watch Tower'], legends: [7366, 'Legends Quest'],
    priestperil: [8115, 'Priest in Peril'], regicide: [8576, 'Regicide'], seaslug: [7374, 'Sea Slug Quest'],
    tree: [7380, 'Tree Gnome Village'], troll: [191, 'Troll Stronghold'], viking: [10115, 'The Fremennik Trials'],
    waterfall: [7350, 'Waterfall Quest'], zombiequeen: [7376, 'Shilo Village'],
};
const itemName = (id: number) => items[id] ?? 'Item ' + id;

// Only expand transport options for a second, explanatory search. Keep
// teleports limited to the actual loadout and preserve Wilderness opt-in.
function diagnosticCaps(entrana = false): TransportCaps {
    const reqs = transports.flatMap(row => row.req ? [row.req as TransportReq] : []);
    const allowed = (ids: number[]) => [...new Set(ids)].filter(id => !entrana || !objTables().entranaBanned.has(id));
    const worn = allowed(reqs.flatMap(r => r.worn ?? []));
    return {
        items: allowed([...worn, ...reqs.flatMap(r => [...r.items ?? [], ...r.anyItems ?? []])]),
        worn, coins: 100_000, hasAxe: true, canSlash: true,
        stats: Object.fromEntries(reqs.flatMap(r => Object.keys(r.stats ?? {}).map(skill => [skill, 99]))),
        quests: [...new Set(reqs.flatMap(r => [...r.quests ?? [], ...r.questsStarted ?? []]))],
    };
}

export function outstanding(plan: Leg[], caps: TransportCaps, reading: TravelReading) {
    return routeReadiness(plan, caps, reading).needs;
}

// A quote describes the carried loadout. Never treat a previous bank snapshot
// or the speculative capabilities used for route discovery as verified stock.
export function routeReadiness(plan: Leg[], caps: TransportCaps, reading: TravelReading) {
    const needs = new Set<string>();
    const levels = new Map<string, number>();
    const fare = coinsForTransportRoute(plan);
    const baseFare = coinsForTransportRoute(plan.filter(({ portal }) =>
        !(portal?.action?.kind === 'npc' && portal.action.probeAdmission)));
    const coins = caps.coins ?? 0;
    if (fare > coins) {
        const admission = plan.some(leg => leg.portal?.action?.kind === 'npc' && leg.portal.action.probeAdmission);
        needs.add('Bring ' + (fare - coins).toLocaleString('en-US') + ' more gp (' + fare.toLocaleString('en-US') + ' gp total)' +
            (admission ? ' if admission is unpaid.' : '.'));
    }
    for (const { portal } of plan) {
        const r = portal?.req;
        if (!r) continue;
        for (const id of r.items ?? []) if (!caps.items?.includes(id)) needs.add('Bring ' + itemName(id) + '.');
        for (const id of r.worn ?? []) if (!caps.worn?.includes(id)) {
            needs.add((caps.items?.includes(id) ? 'Equip ' : 'Bring and equip ') + itemName(id) + '.');
        }
        if (r.anyItems && !r.anyItems.some(id => caps.items?.includes(id))) needs.add('Bring ' + r.anyItems.map(itemName).join(' or ') + '.');
        if (r.axe && !caps.hasAxe) needs.add('Bring a woodcutting axe.');
        if (r.slash && !canSlash(caps)) needs.add('Bring a knife or equip a slash weapon.');
        for (const [skill, level] of Object.entries(r.stats ?? {})) {
            levels.set(skill, Math.max(levels.get(skill) ?? 0, level));
        }
        for (const key of [...r.quests ?? [], ...r.questsStarted ?? []]) {
            const complete = r.quests?.includes(key);
            if (caps.quests?.includes(key) || !complete && caps.questsStarted?.includes(key)) continue;
            const [component, name] = quests[key] ?? [-1, key];
            if (!reading.journal?.[component]) needs.add('Verify ' + name + (complete ? ' completion' : ' has started') + ' (journal unreported).');
            else needs.add((complete ? 'Complete ' : 'Start ') + name + '.');
        }
        if (r.banned === 'entrana') {
            for (const item of [...reading.pack?.items ?? [], ...reading.worn?.items ?? []]) {
                if (objTables().entranaBanned.has(item.id)) needs.add('Bank ' + item.name + ' before boarding for Entrana.');
            }
        }
    }
    for (const [skill, level] of levels) {
        const current = caps.stats?.[skill];
        if (current === undefined || current < level) needs.add(skill[0]!.toUpperCase() + skill.slice(1) + ' ' + level +
            (current === undefined ? ' (level unknown).' : ' (currently ' + current + ').'));
    }
    const skills = [...levels].map(([name, required]) => ({
        name, required, current: caps.stats?.[name] ?? null,
    }));
    return { needs: [...needs], checklist: { baseFare, fare, coins, skills } };
}

// Explain a failed command with the same requirements as the map preview.
// A diagnostic route is never dispatched.
export async function explainTravelFailure(state: BotWorldState, to: TravelTile) {
    const player = state.player;
    if (!state.inGame || !player || player.isDead) return [];
    const from = { x: player.worldX, z: player.worldZ, level: player.level };
    const caps = travelCapabilities(state, nonJewelleryTeleports);
    const { plan } = await requestToolkitRoute(from, to, {
        graph: 'v3', maxPortals: 12, maxMs: 3000, transports: diagnosticCaps(), teleports: caps.teleports,
    }, executionContext.getStore()?.signal);
    const end = plan?.at(-1)?.waypoints.at(-1);
    if (!plan || end?.x !== to.x || end.z !== to.z) return [];
    return outstanding(plan, caps.transports, {
        from, journal: state.questJournal, pack: { availability: 'live', items: state.inventory },
        worn: { availability: 'live', items: state.equipment },
    });
}

function routeDetails(plan: Leg[], from: TravelTile) {
    let start = from;
    return plan.map(({ waypoints, portal, teleport }) => {
        const edge = portal ?? teleport;
        const leg = {
            start, points: waypoints.map(p => [p.x, p.z]),
            via: edge && (edge.label || edge.id || 'Change floors'), landing: edge?.dest,
        };
        if (edge) start = edge.dest;
        return leg;
    });
}

export async function travelTileProblem(to: TravelTile, directory: string, signal: AbortSignal) {
    const terrain = (await travelAtlas()).terrain(to);
    if (terrain) return terrain;
    const tile = await executionContext.run({ signal }, () =>
        requestPathfinding(join(directory, 'pathfinding.sock'), { type: 'tile', ...to }));
    return tile.walkable ? null : 'This tile is blocked.';
}

export async function previewTravel(reading: TravelReading, to: TravelTile, directory: string, signal: AbortSignal) {
    const problem = await travelTileProblem(to, directory, signal);
    if (problem) return { status: 'invalid', message: problem };
    const socket = join(directory, 'pathfinding.sock');
    const { from, pack, worn } = reading;
    return executionContext.run({ signal, toolkitPlannerSocket: join(directory, 'toolkit.sock') }, async () => {
        if (!from) return { status: 'unknown', message: 'No live bot position. Route and requirements unavailable.' };
        if (pack?.availability !== 'live' || worn?.availability !== 'live') {
            return { status: 'unknown', message: 'Live backpack or equipment unavailable.' };
        }
        // The existing runtime publishes a projection of the fields used by
        // travelCapabilities. Skills and journal come from the latest observation.
        const caps = travelCapabilities({
            player: { spellbook: reading.spellbook },
            inventory: pack.items, equipment: worn.items, questJournal: reading.journal,
            skills: Object.entries(reading.levels ?? {}).map(([name, level]) => ({ name, level })),
        } as BotWorldState, nonJewelleryTeleports);
        const search = (transports: TransportCaps) => requestToolkitRoute(from, to, {
            graph: 'v3', maxPortals: 12, maxMs: 3000, transports, teleports: caps.teleports,
        }, signal);
        const first = await search(caps.transports);
        let result = first;
        if (!first.plan && (!first.error || first.reason === 'insufficient_transport_funds')) {
            // Try the funded version first if the planner already confirmed it.
            if (first.reason === 'insufficient_transport_funds') result = await search({ ...caps.transports, coins: 100_000 });
            if (!result.plan && !result.error) result = await search(diagnosticCaps());
            // A Dramen staff (Zanaris) is itself banned from Entrana.
            if (!result.plan && !result.error && caps.transports.items?.some(id => objTables().entranaBanned.has(id))) {
                result = await search(diagnosticCaps(true));
            }
        }
        signal.throwIfAborted();
        const plan = result.plan;
        if (!plan?.length) return { status: 'unrouted', message: result.error
            ? 'Route search unavailable or timed out. Try again.' : 'No route found. Requirements unknown.' };
        const legs = routeDetails(plan, from);
        const last = legs.at(-1)!;
        const end = last.points.at(-1);
        if (!end || last.start.level !== to.level || last.landing) {
            return { status: 'unrouted', message: 'The planner could not confirm the final tile.' };
        }
        // A toolkit approach can stop adjacent to an object. For coordinates
        // the last step must actually reach the selected square.
        if (end[0] !== to.x || end[1] !== to.z) {
            const tail = await requestPathfinding(socket, { type: 'route', level: to.level, srcX: end[0]!, srcZ: end[1]!,
                destX: to.x, destZ: to.z, maxWaypoints: 500 });
            const reached = tail.waypoints.at(-1);
            if (reached?.x !== to.x || reached.z !== to.z) {
                return { status: 'unrouted', message: 'The route stops short of this tile.' };
            }
            last.points.push(...tail.waypoints.map(p => [p.x, p.z]));
        }
        const { needs, checklist } = routeReadiness(plan, caps.transports, reading);
        return { status: needs.length ? 'requirements' : 'ready', legs, needs, checklist };
    });
}
