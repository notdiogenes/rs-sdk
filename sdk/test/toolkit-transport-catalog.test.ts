import { expect, test } from 'bun:test';
import { allTransports, currentToolkitTransportVersion, installToolkitTransports, planCacheStats,
    planMultiLevel, type PlanOpts } from '../navgrid/levels';
import { reachStats } from '../navgrid/reach';
import transports from '../navgrid/transports.json';

const shipId = 'ship-ardougne-brimhaven';

test('an invalid candidate leaves every installed record unchanged', () => {
    const before = allTransports();
    const ship = transports.find(record => record.id === shipId)!;
    expect(before).toHaveLength(transports.length);
    expect(() => installToolkitTransports([...transports, ship])).toThrow('Duplicate toolkit transport ID');
    expect(() => installToolkitTransports([{ ...ship, req: { coins: '31' } }])).toThrow('Invalid toolkit transport');
    expect(() => installToolkitTransports([{ ...ship,
        action: { kind: 'npc', npc: 381, npcOp: 1, then: 'land', choose: ['['] },
    }])).toThrow('Invalid toolkit transport');
    expect(() => installToolkitTransports([{ ...ship, retryOnRespawn: true }])).toThrow('Invalid toolkit transport');
    expect(allTransports()).toBe(before);
});

test('transport updates preserve unchanged records and version only changed behavior', () => {
    const before = allTransports();
    const original = before.find(record => record.id === shipId)!;
    const control = before.find(record => record.id === 'ship-brimhaven-ardougne')!;
    try {
        expect(installToolkitTransports(transports.map(record => ({ ...record })))).toBe(false);
        expect(allTransports()).toBe(before);
        const cosmetic = transports.map(record => record.id === shipId ? { ...record, label: 'Sailing to Brimhaven', cost: 42 } : record);
        expect(installToolkitTransports(cosmetic)).toBe(true);
        expect(currentToolkitTransportVersion(shipId)).toBe(original.transportVersion);
        expect(allTransports().find(record => record.id === shipId)?.label).toBe('Sailing to Brimhaven');
        expect(allTransports().find(record => record.id === control.id) === control).toBe(true);

        const changed = cosmetic.map(record => record.id === shipId ? { ...record, req: { coins: 31 } } : record);
        expect(installToolkitTransports(changed)).toBe(true);
        expect(currentToolkitTransportVersion(shipId) === original.transportVersion).toBe(false);
        expect(original.req?.coins).toBe(30);
        expect(Object.isFrozen(original.req)).toBe(true);
        expect(currentToolkitTransportVersion(control.id)).toBe(control.transportVersion);

        expect(installToolkitTransports(changed.filter(record => record.id !== shipId))).toBe(true);
        expect(currentToolkitTransportVersion(shipId)).toBeUndefined();
        expect(allTransports().find(record => record.id === control.id) === control).toBe(true);
    } finally {
        installToolkitTransports(transports);
    }
});

test('a hot transport update refreshes a cached route without rebuilding warmed reachability', () => {
    const ship = transports.find(record => record.id === shipId)!;
    const from = { ...ship.stand!, level: ship.level };
    const opts: PlanOpts = { graph: 'v3', maxPortals: 1, maxMs: 8000, transports: { coins: 30 } };
    const route = () => planMultiLevel(from, ship.dest, opts);
    const before = route();
    expect(before?.find(leg => leg.portal?.id === shipId)?.portal?.req?.coins).toBe(30);
    const reach = reachStats();
    expect(reach.built).toBe(true);
    route();
    expect(planCacheStats().hits).toBeGreaterThan(0);

    try {
        const edited = transports.map(record => record.id === shipId ? { ...record, req: { coins: 31 } } : record);
        expect(installToolkitTransports(edited)).toBe(true);
        expect(reachStats()).toEqual(reach);
        expect(route()?.some(leg => leg.portal?.id === shipId) ?? false).toBe(false);
        expect(before?.find(leg => leg.portal?.id === shipId)?.portal?.req?.coins).toBe(30);
    } finally {
        installToolkitTransports(transports);
    }
    expect(route()?.some(leg => leg.portal?.id === shipId)).toBe(true);
}, 30_000);
