import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { activity, activityIds } from './dashboard-task-catalog';
import dt from './quest-dt-supplies.json';
import other from './quest-non-dt-supplies.json';

const quests = activityIds.filter(id => activity(id).category === 'Quests');
const audit = { ...dt, ...other };
const root = join(import.meta.dir, '..');
const evidence: Record<string, string> = { 'dorics-quest': 'evidence/mining' };

test('every catalog quest has an item and acquisition audit with controller sources', async () => {
    expect([...Object.keys(dt), ...Object.keys(other)].sort()).toEqual([...quests].sort());
    for (const id of quests) {
        const entry = audit[id as keyof typeof audit];
        expect(entry.needs.length, id).toBeGreaterThan(0);
        expect(entry.route.trim().length, id).toBeGreaterThan(0);
        expect(entry.sources, id).toContain('control/tasks/' + activity(id).script);
        for (const path of entry.sources) expect(await Bun.file(join(root, path)).exists(), path).toBe(true);
    }
});

type Source = { id: string; case: string };
type Item = { itemId: number; count: number; cohort: string; sources: Source[] };
type Trial = {
    case: { id: string; scenarios: string[]; supplyTarget?: { id: number; count: number; source: string } };
    outcome: string;
    initial: { inventory: Record<number, number> };
    reloaded: { inventory: Record<number, number>; journal: string; dead: boolean };
    reloadChecks: Record<string, unknown>;
    checkpointSaveSha256: string;
};

function provesShortage(trial: Trial, item: Item, source: Source) {
    const target = trial.case.supplyTarget;
    return trial.case.id === source.case && trial.case.scenarios.includes('I02') &&
        trial.outcome === 'pass' && target?.source === source.id && target.id === item.itemId &&
        target.count === item.count && item.count > 0 && (trial.initial.inventory[item.itemId] ?? 0) < item.count &&
        !!trial.reloaded && !trial.reloaded.dead && Object.keys(trial.reloadChecks).length > 0 &&
        /^[a-f0-9]{64}$/.test(trial.checkpointSaveSha256) &&
        ((trial.reloaded.inventory[item.itemId] ?? 0) >= item.count || trial.reloaded.journal === 'complete');
}

test('stocked starts, blocks, unrelated providers and unconfirmed reloads cannot prove a shortage', () => {
    const item = { itemId: 557, count: 6, cohort: 'gather', sources: [] };
    const source = { id: 'betty', case: 'missing-earth' };
    const trial: Trial = {
        case: { id: source.case, scenarios: ['I02'], supplyTarget: { id: 557, count: 6, source: source.id } },
        outcome: 'pass', initial: { inventory: { 557: 4 } },
        reloaded: { inventory: { 557: 6 }, journal: 'in-progress', dead: false },
        checkpointSaveSha256: 'a'.repeat(64), reloadChecks: { inventory: true },
    };
    expect(provesShortage(trial, item, source)).toBe(true);
    for (const change of [{ initial: { inventory: { 557: 6 } } }, { outcome: 'block' }, { reloadChecks: {} },
        { reloaded: { ...trial.reloaded, inventory: {} } }, { case: { ...trial.case, scenarios: [] } }]) {
        expect(provesShortage({ ...trial, ...change }, item, source)).toBe(false);
    }
    expect(provesShortage(trial, item, { ...source, id: 'bank' })).toBe(false);
});

test('quest verification requires passing insufficient-supply runs for the declared sources', async () => {
    for (const id of quests) {
        const meta = activity(id);
        if (meta.verification === 'unverified') continue;
        const directory = evidence[id];
        expect(directory, id + ' needs a reviewed shortage campaign').toBeTruthy();
        const project = join(root, 'control/bench/projects', id);
        const suite = await Bun.file(join(project, 'suite.json')).json();
        expect(suite.script).toBe('control/tasks/' + meta.script);
        const needs: Item[] = suite.itemFallbacks;
        expect(needs.length, id).toBeGreaterThan(0);
        expect(needs.some(item => item.sources.some(source => source.id !== 'bank')), id).toBe(true);
        for (const cohort of new Set(needs.map(i => i.cohort))) {
            let candidate: string | undefined;
            for (const prefix of ['lock', 'live']) {
                const report = await Bun.file(join(project, directory!, prefix + '-' + cohort + '.json')).json();
                expect(report).toMatchObject({ status: 'PASS', cohort, failures: 0, incomplete: 0,
                    ...(prefix === 'lock' ? { mode: 'lockstep', simulationTickMs: 400, gate: 'simulation' }
                        : { mode: 'realtime', tickMs: 400, gate: 'pass' }) });
                expect(report.candidate).toMatch(/^[a-f0-9]{40}$/);
                candidate ??= report.candidate;
                expect(report.candidate).toBe(candidate);
                const trials = Object.values<Trial>(report.cases);
                for (const item of needs.filter(i => i.cohort === cohort)) {
                    expect(item.sources.length).toBeGreaterThan(0);
                    for (const source of item.sources) {
                        expect(trials.some(trial => provesShortage(trial, item, source)),
                            [id, prefix, cohort, source.case].join(' / ')).toBe(true);
                    }
                }
            }
        }
    }
});
