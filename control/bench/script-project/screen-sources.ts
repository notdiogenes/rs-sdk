import { join } from 'node:path';
import type { Coord, PlanOpts } from '../../../sdk/navgrid/levels';

interface Query {
    cohort: string;
    itemId: number;
    source: string;
    from: Coord;
    to: Coord;
    transports?: PlanOpts['transports'];
    teleports?: PlanOpts['teleports'];
}

function isTile(value: Coord | undefined): boolean {
    return value != null && Number.isInteger(value.x) && Number.isInteger(value.z) &&
        Number.isInteger(value.level) && value.x >= 0 && value.z >= 0 && value.level >= 0;
}

const [candidate, filename] = Bun.argv.slice(2);
const queries = await Bun.file(filename!).json() as Query[];
if (!Array.isArray(queries) || !queries.length || !queries.every(query =>
    query && typeof query.cohort === 'string' && query.cohort && Number.isInteger(query.itemId) &&
    query.itemId >= 0 && typeof query.source === 'string' && query.source && isTile(query.from) && isTile(query.to))) {
    throw new Error('Expected source queries with a cohort, itemId, source, and legal entry and approach tiles');
}

console.log = console.error;
const { planMultiLevel, toolkitPortalKey } = await import(join(candidate!, 'sdk/navgrid/levels.ts')) as
    typeof import('../../../sdk/navgrid/levels');
const { isTileWalkable } = await import(join(candidate!, 'sdk/navgrid/routing-collision.ts')) as
    typeof import('../../../sdk/navgrid/routing-collision');
const graph = 'v3';
const maxMs = 8000;

const results = queries.map(query => {
    const { from, to, transports, teleports } = query;
    if (!isTileWalkable(from.level, from.x, from.z) || !isTileWalkable(to.level, to.x, to.z)) {
        return { ...query, status: 'blocked-entry-or-approach' };
    }
    let exhausted = false;
    const legs = planMultiLevel(from, to, { graph, maxMs, transports, teleports }, () => { exhausted = true; });
    if (!legs) return { ...query, status: exhausted ? 'search-budget-exhausted' : 'no-route-in-current-graph' };
    const end = legs.at(-1)?.waypoints.at(-1);
    if (!end || end.x !== to.x || end.z !== to.z) return { ...query, status: 'approach-not-reached' };
    return {
        ...query,
        status: 'route-found-offline',
        transitions: legs.flatMap(leg => leg.portal ? [toolkitPortalKey(leg.portal)] : leg.teleport ? [leg.teleport.id] : []),
    };
});

process.stdout.write(JSON.stringify({ evidence: 'offline-screen', graph, maxMs, results }, null, 2) + '\n');
