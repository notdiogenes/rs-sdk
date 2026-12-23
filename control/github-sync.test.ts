import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncCheckout, syncQueue } from './github-sync';

test('catch up without a webhook, reject stale fetches, preserve local changes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'fleet-sync-'));
    const repo = 'test/fixture';
    const origin = 'https://github.com/' + repo + '.git';
    const checkout = join(dir, 'checkout');
    const source = join(dir, 'source');
    const git = (cwd: string, ...args: string[]) => execFileSync('git',
        ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', '-C', cwd, ...args],
        { encoding: 'utf8' }).trim();
    function commit(value: string) {
        writeFileSync(join(source, 'file'), value);
        git(source, 'add', 'file');
        git(source, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', 'commit', '-qm', value);
        return git(source, 'rev-parse', 'HEAD');
    }
    try {
        git(dir, 'init', '-q', '-b', 'main', source);
        const first = commit('one');
        git(dir, 'clone', '-q', source, checkout);
        git(checkout, 'remote', 'set-url', 'origin', origin);
        git(checkout, 'config', 'url.' + pathToFileURL(source).href + '.insteadOf', origin);
        const second = commit('two');
        await assert.rejects(syncCheckout(checkout, repo, 'a'.repeat(40)));
        assert.equal(git(checkout, 'rev-parse', 'HEAD'), first);
        assert.equal(await syncCheckout(checkout, repo), second);
        const third = commit('three');
        const local = join(checkout, 'file');
        writeFileSync(local, 'local');
        await assert.rejects(syncCheckout(checkout, repo, third), /clean/);
        assert.equal(readFileSync(local, 'utf8'), 'local');
        git(checkout, 'restore', 'file');
        await assert.rejects(syncCheckout(checkout, 'other/repo'), /origin/);
        assert.equal(await syncCheckout(checkout, repo, second), third);
        assert.equal(await syncCheckout(checkout, repo), third);
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('persist work across failures, coalesce pushes and resume polling after restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'fleet-queue-'));
    const pending = join(dir, 'pending');
    const first = 'a'.repeat(40), latest = 'b'.repeat(40);
    const calls: Array<string | undefined> = [];
    let delay: number | undefined;
    const schedule = ((_: unknown, ms: number) => { delay = ms; return undefined; }) as unknown as typeof setTimeout;
    try {
        const q = syncQueue(dir, async revision => {
            calls.push(revision);
            throw new Error('offline fixture');
        }, schedule);
        q.enqueue(first);
        q.enqueue(latest);
        await new Promise(resolve => setTimeout(resolve, 0));
        assert.deepEqual([...calls], [first]);
        assert.equal(delay, 0);
        await q.drain();
        assert.deepEqual([...calls], [first, latest]);
        assert.equal(delay, 6000);
        assert.equal(readFileSync(pending, 'utf8'), latest);
        const restarted = syncQueue(dir, async revision => {
            calls.push(revision);
            return latest;
        }, schedule);
        await restarted.drain();
        assert.equal(existsSync(pending), false);
        assert.equal(delay, 300000);
        await restarted.drain();
        assert.deepEqual(calls, [first, latest, latest, undefined]);
        assert.throws(() => restarted.enqueue('bad'));
    } finally { rmSync(dir, { recursive: true, force: true }); }
});
