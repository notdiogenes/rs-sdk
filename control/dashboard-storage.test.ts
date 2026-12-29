import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, link, mkdtemp, symlink, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { measureStorage, storageReport, storageRoots } from './dashboard-storage.ts';

test('allocated blocks, nested snapshots, shared files, hidden names and symlinks', async () => {
    const home = await mkdtemp(join(tmpdir(), 'fleet-space-'));
    const state = join(home, 'state');
    const revision = 'a'.repeat(40);
    const snapshot = join(state, 'task-snapshots', '.fleet-tasks-' + revision + '-ABC123');
    const sync = join(home, 'rs-sdk-sync');
    await mkdir(snapshot, {recursive: true});
    await mkdir(sync);
    await writeFile(join(snapshot, 'payload'), Buffer.alloc(2 ** 21, 5));
    await link(join(snapshot, 'payload'), join(sync, 'duplicate'));
    await writeFile(join(state, 'private-name'), Buffer.alloc(2 ** 21, 2));
    await symlink(state, join(home, 'rs-sdk-alias'));
    await symlink(state, join(sync, 'link'));
    const roots = (await storageRoots(state, home)).filter(root => root.path.startsWith(home + '/'));
    assert.equal(roots.length, 2);
    const report = await measureStorage(roots);
    assert.equal(report.partial, false);
    assert.equal(report.groups.length, 1);
    const group = report.groups[0]!;
    assert.ok(group.bytes >= 4 * 1024 * 1024);
    assert.equal(group.children.length, 2);
    assert.ok(group.children.find(c => c.label === 'task-snapshots/aaaaaaaaaaaa-ABC123')!.bytes >= (await stat(join(snapshot, 'payload'))).blocks * 512);
    assert.doesNotMatch(JSON.stringify(report), /private-name|payload|fleet-space-/);
    const incomplete = await measureStorage([...roots, {path: join(home, 'absent'), kind: 'cache', label: 'absent'}]);
    assert.equal(incomplete.partial, true);
});

test('authenticate each read, refuse custom inputs, coalesce and cache scans', async () => {
    let count = 0;
    const handler = storageReport(async () => {
        count++;
        return { groups: [], partial: false, sampledAt: Date.now() };
    });
    const read = (origin = 'https://fleet.test', body = '{}', extra = '') =>
        handler(new Request('https://fleet.test/bots/activity?view=storage-report' + extra, {
            method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body,
        }), async req => req.headers.get('Origin') === 'https://fleet.test');
    assert.equal((await handler(new Request('https://fleet.test/'), async () => true)).status, 405);
    assert.equal((await read('')).status, 401);
    assert.equal((await read('https://wrong.test')).status, 401);
    assert.equal((await read(undefined, '{"path":"/"}')).status, 400);
    assert.equal((await read(undefined, '{}', '&extra=1')).status, 400);
    assert.equal(count, 0);
    const results = await Promise.all([read(), read()]);
    assert.equal(results[0]!.status, 202);
    assert.equal((await read()).status, 200);
    assert.equal((await read('https://wrong.test')).status, 401);
    assert.equal(count, 1);
});
