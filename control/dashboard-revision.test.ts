import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { toolkitPlannerInputChanged } from './dashboard-toolkit-planner';

test('client route changes remain compatible with the pinned shared toolkit solver', () => {
    expect(toolkitPlannerInputChanged('sdk/navgrid/travel-executor.ts')).toBe(false);
    expect(toolkitPlannerInputChanged('sdk/navgrid/planner-client.ts')).toBe(false);
    for (const input of ['sdk/navgrid/planner-service.ts', 'sdk/navgrid/planner-engine.ts',
        'sdk/navgrid/portals.json', 'sdk/collision-data.json', 'server/content/pack/loc.pack']) {
        expect(toolkitPlannerInputChanged(input)).toBe(true);
    }
});

function rolloutFixture(run: (fixture: {
    worker: (operation: 'changed' | 'record') => number;
    web: (operation: 'changed' | 'record') => number;
    legacyWorker: (stamp?: string) => void;
    update: (path: string) => void;
}) => void) {
    const directory = mkdtempSync(join(process.cwd(), '.fleet-revision-test-'));
    const source = join(directory, 'control');
    const script = join(import.meta.dir, 'dashboard-revision.sh');
    try {
        mkdirSync(source);
        for (const file of readdirSync(import.meta.dir, { withFileTypes: true })) {
            if (file.isFile()) symlinkSync(join(import.meta.dir, file.name), join(source, file.name));
        }
        symlinkSync(join(import.meta.dir, '../castle-wars'), join(directory, 'castle-wars'));
        symlinkSync(join(import.meta.dir, '../server'), join(directory, 'server'));
        mkdirSync(join(source, 'world-map'));
        writeFileSync(join(source, 'world-map', 'overview.bin'), 'original map');
        for (const path of ['sdk', 'sdk/navgrid']) {
            const original = join(import.meta.dir, '..', path);
            const copy = join(directory, path);
            mkdirSync(copy);
            for (const name of readdirSync(original)) {
                if (path === 'sdk' && name === 'navgrid') continue;
                symlinkSync(join(original, name), join(copy, name));
            }
        }
        const revision = (role: 'worker' | 'web', operation: 'changed' | 'record') => {
            const result = Bun.spawnSync(['bash', script, source, join(directory, role), operation, role], {
                stdout: 'pipe', stderr: 'pipe',
            });
            expect(result.stderr.toString()).toBe('');
            return result.exitCode;
        };
        run({
            worker: operation => revision('worker', operation),
            web: operation => revision('web', operation),
            legacyWorker: stamp => writeFileSync(join(directory, 'worker'), (stamp ?? 'old worker checksum') + '\n'),
            update(path) {
                const file = join(source, path);
                mkdirSync(dirname(file), { recursive: true });
                rmSync(file, { force: true });
                writeFileSync(file, '// Changed by the rollout fixture.\n');
            },
        });
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

test('a controlled upgrade leaves an unstamped or previous worker running', () => {
    rolloutFixture(({ worker, legacyWorker, update }) => {
        expect(worker('changed')).toBe(1);
        legacyWorker();
        update('dashboard-worker.ts');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v2');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v3');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v4');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v5');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v6');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v7');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v8');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v9');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v14');
        expect(worker('changed')).toBe(1);
        legacyWorker('Fleet Desk worker restart inputs v16');
        expect(worker('changed')).toBe(1);
        expect(worker('record')).toBe(0);
        expect(worker('changed')).toBe(1);
    });
});

test('only process-owner changes match the worker restart condition after activation', () => {
    rolloutFixture(({ worker, web, update }) => {
        expect(worker('record')).toBe(0);
        expect(web('record')).toBe(0);
        for (const path of [
            'tasks/pickpocket.ts', 'tasks/quests/black-knights-fortress.ts', 'mining-routes.ts',
            'dashboard-plan.ts', 'dashboard-task-catalog.ts', 'dashboard-worker-policy.ts', 'dashboard-worker-api.ts',
            'dashboard-task-policy.ts', 'dashboard-supervisor-policy.ts', 'dashboard-supervisor-service.ts',
            'dashboard-fleet.css', 'public-status-controls.js',
        ]) update(path);
        expect(worker('changed')).toBe(1);
        expect(web('changed')).toBe(1);

        update('world-map/overview.bin');
        expect(web('changed')).toBe(0);
        expect(worker('changed')).toBe(1);
        expect(web('record')).toBe(0);

        update('dashboard-console.ts');
        expect(web('changed')).toBe(0);
        expect(worker('changed')).toBe(1);
        expect(web('record')).toBe(0);

        update('dashboard-worker-restart.ts');
        expect(web('changed')).toBe(0);
        expect(worker('changed')).toBe(1);
        expect(web('record')).toBe(0);

        update('dashboard-public-pvp.ts');
        expect(web('changed')).toBe(0);
        expect(worker('changed')).toBe(1);
        expect(web('record')).toBe(0);

        for (const file of ['duel-archive.ts', 'duel-capture.ts']) {
            update(file);
            expect(web('changed')).toBe(0);
            expect(worker('changed')).toBe(1);
            expect(web('record')).toBe(0);
        }
        update('dashboard-web.ts');
        expect(web('changed')).toBe(0);
        expect(worker('changed')).toBe(1);

        update('dashboard-revisions.ts');
        expect(worker('changed')).toBe(0);
        expect(worker('record')).toBe(0);

        update('dashboard-plan-runner.ts');
        expect(worker('changed')).toBe(0);
        for (const path of ['fleet-gateway.ts', '../sdk/state-stream.ts', 'dashboard-runtime-pools.ts', 'runtime-task-host.ts', 'runtime-task-worker.ts',
            'adapter-release.ts', 'fleet-task.ts', 'shared-entry.ts', 'shared-tasks.ts', '../sdk/execution-context.ts', '../sdk/local-sdk-frames.ts', 'dashboard-toolkit-planner.ts']) {
            expect(worker('record')).toBe(0);
            update(path);
            expect(worker('changed')).toBe(0);
        }
    });
});

test('a transport catalog edit leaves the worker restart stamp unchanged', () => {
    rolloutFixture(({ worker, update }) => {
        expect(worker('record')).toBe(0);
        update('../sdk/navgrid/transports.json');
        expect(worker('changed')).toBe(1);
        update('../sdk/navgrid/planner-service.ts');
        expect(worker('changed')).toBe(0);
    });
});
