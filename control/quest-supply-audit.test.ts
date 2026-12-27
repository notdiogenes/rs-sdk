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

type Source = { id: string; case?: string; candidateReason?: string };
type Item = { itemId: number; count: number; cohort: string; sources: Source[] };
type Trial = {
    case: { id: string; scenarios: string[]; supplyTarget?: { id: number; count: number; source: string } };
    outcome: string;
    initial: { inventory: Record<number, number> };
    reloaded: { inventory: Record<number, number>; journal: string; dead: boolean };
    reloadChecks: Record<string, unknown>;
    checkpointSaveSha256: string;
    events: {
        name: string; id?: number; source?: string; itemId?: number; carried?: number; remaining?: number;
        finish?: { type: string; skill: string; level: number };
        supplies?: { id: number; before: number; carried: number }[];
    }[];
};

// A scenario declares what should happen. Require an observed acquisition
// as well, including when the item was consumed before the final save.
function observedSource({ events }: Trial, item: Item, source: Source) {
    const satisfied = (provider: string) => events.some(e => e.name === 'requirement-satisfied' &&
        e.source === provider && e.itemId === item.itemId && (e.carried ?? 0) >= item.count && e.remaining === 0);
    if (satisfied(source.id)) return true;
    if (source.id === 'bank' && events.some(e => e.name === 'quest-bank-loadout' &&
        e.supplies?.some(row => row.id === item.itemId && row.before < item.count && row.carried >= item.count))) return true;
    // Doric's original reports predate the common receipt for tools and training.
    if (source.id === 'train-then-mine') return satisfied('doric-mine') &&
        events.some(e => e.name === 'production-prerequisite-confirmed' && e.finish?.type === 'level' &&
            e.finish.skill === 'Mining' && e.finish.level >= 15);
    return item.count === 1 && events.some(e => e.name === 'doric-tool' && e.id === item.itemId && e.source === source.id);
}

function provesShortage(trial: Trial, item: Item, source: Source) {
    const target = trial.case.supplyTarget;
    return trial.case.id === source.case && trial.case.scenarios.includes('I02') &&
        trial.outcome === 'pass' && target?.source === source.id && target.id === item.itemId &&
        target.count === item.count && item.count > 0 && (trial.initial.inventory[item.itemId] ?? 0) < item.count &&
        observedSource(trial, item, source) && !!trial.reloaded && !trial.reloaded.dead && Object.keys(trial.reloadChecks).length > 0 &&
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
        events: [{ name: 'requirement-satisfied', source: 'betty', itemId: 557, carried: 6, remaining: 0 }],
        checkpointSaveSha256: 'a'.repeat(64), reloadChecks: { inventory: true },
    };
    expect(provesShortage(trial, item, source)).toBe(true);
    for (const change of [{ initial: { inventory: { 557: 6 } } }, { outcome: 'block' }, { events: [] },
        { events: [{ ...trial.events[0]!, source: 'aubury' }] }, { events: [{ ...trial.events[0]!, carried: 5 }] }, { reloadChecks: {} },
        { reloaded: { ...trial.reloaded, inventory: {} } }, { case: { ...trial.case, scenarios: [] } }]) {
        expect(provesShortage({ ...trial, ...change }, item, source)).toBe(false);
    }
    expect(provesShortage(trial, item, { ...source, id: 'bank' })).toBe(false);
});

// A Lockstep Verified badge can record a full local route without claiming that
// all shortage and recovery variants have qualified on the deployed inputs.
// Keep this narrow, explicitly enumerated receipt basis separate from reviewed
// source campaigns; a production Verified label still requires those campaigns.
const fullRoutePoints: Record<string, number> = {
    'death-plateau': 1, 'troll-stronghold': 1, 'tourist-trap': 2, 'temple-of-ikov': 1,
    'waterfall-quest': 1, 'priest-in-peril': 2, 'the-dig-site': 2,
};

test('historical full-route Lockstep Verified labels have empty-start and saved-completion evidence', async () => {
    for (const id of quests) {
        const meta = activity(id);
        if (meta.verification !== 'lockstep-verified' || evidence[id] || !(id in fullRoutePoints)) continue;
        const receipt = await Bun.file(join(root, 'control/bench/evidence/dt/empty', id + '-shared.json')).json();
        expect(receipt, id).toMatchObject({ quest: id, journal: meta.journal, seed: 216, status: 'PASS',
            exit: 0, gate: 'simulation', freshGatePasses: 0, expectedPoints: fullRoutePoints[id],
            fixture: { inventory: [], bank: [], equipment: [] }, initial: { journal: 'not-started' } });
        expect(receipt.fixture.skills).toMatchObject({ Attack: 99, Strength: 99, Defence: 99, Hitpoints: 99 });
        expect(receipt.auditSha256).toMatch(/^[a-f0-9]{64}$/);
        for (const path of ['control/bench/dt-empty.py', 'control/tasks/' + meta.script,
            'control/tasks/item-providers.ts', 'sdk/item-requirements.ts']) {
            expect(receipt.inputs[path], id + ' / ' + path).toMatch(/^[a-f0-9]{64}$/);
        }
        for (const state of [receipt.finish, receipt.reload]) {
            expect(state, id).toMatchObject({ journal: 'complete', points: receipt.initial.points + fullRoutePoints[id],
                dialog: false, modal: false });
        }
    }
});

test('reviewed shortage campaigns and production verification require passing insufficient-supply runs for the declared sources', async () => {
    for (const id of quests) {
        const meta = activity(id);
        if (meta.verification === 'unverified') continue;
        const directory = evidence[id];
        // Historical full-route evidence supports only the display label. It
        // never bypasses the production gate or discards a reviewed campaign.
        if (meta.verification === 'lockstep-verified' && !directory && id in fullRoutePoints) continue;
        expect(directory, id + ' needs a reviewed shortage campaign').toBeTruthy();
        const project = join(root, 'control/bench/projects', id);
        const suite = await Bun.file(join(project, 'suite.json')).json();
        expect(suite.script).toBe('control/tasks/' + meta.script);
        const needs: Item[] = suite.itemFallbacks;
        expect(needs.length, id).toBeGreaterThan(0);
        expect(needs.some(item => item.sources.some(source => source.id !== 'bank')), id).toBe(true);
        for (const cohort of new Set(needs.map(i => i.cohort))) {
            const lock = await Bun.file(join(project, directory!, 'lock-' + cohort + '.json')).json();
            const modern = lock.gate === 'lockstep-pass';
            expect(lock).toMatchObject({ status: 'PASS', cohort, failures: 0, incomplete: 0,
                mode: 'lockstep', simulationTickMs: 400, gate: modern ? 'lockstep-pass' : 'simulation' });
            expect(lock.candidate).toMatch(/^[a-f0-9]{40}$/);
            if (modern) {
                expect(lock.qualificationPolicy).toBe('quest-lockstep-v1');
                expect(lock.freshGatePasses).toBeGreaterThan(0);
                expect(lock.onlyCase ?? null).toBeNull();
            }
            const representatives = needs.filter(i => i.cohort === cohort).flatMap(item => {
                expect(item.sources.length).toBeGreaterThan(0);
                for (const source of item.sources.filter(s => !s.case)) {
                    expect(source.candidateReason?.trim()).toBeTruthy();
                }
                const wired = item.sources.filter(s => !!s.case);
                expect(wired.length).toBeGreaterThan(0);
                return wired.map(source => ({ item, source }));
            });
            const trials = Object.values<Trial>(lock.cases);
            const native: typeof representatives = [];
            for (const { item, source } of representatives) {
                expect(trials.some(trial => provesShortage(trial, item, source)),
                    [id, 'lock', cohort, source.case].join(' / ')).toBe(true);
                if (modern) {
                    const timing = lock.timingReviews?.[source.case!];
                    expect(typeof timing?.required).toBe('boolean');
                    expect(typeof timing?.reason === 'string' && timing.reason.trim().length > 0).toBe(true);
                    if (timing.required) native.push({ item, source });
                } else native.push({ item, source });
            }
            if (native.length) {
                const live = await Bun.file(join(project, directory!, 'live-' + cohort + '.json')).json();
                expect(live).toMatchObject({ status: 'PASS', cohort, failures: 0, incomplete: 0,
                    mode: 'realtime', tickMs: 400, candidate: lock.candidate });
                expect(modern ? ['replay', 'pass'].includes(live.gate) : live.gate === 'pass').toBe(true);
                const liveTrials = Object.values<Trial>(live.cases);
                for (const { item, source } of native) {
                    expect(liveTrials.some(trial => provesShortage(trial, item, source)),
                        [id, 'live', cohort, source.case].join(' / ')).toBe(true);
                }
            }
        }
    }
});
