import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

test('the running quest can reread the west-side journal before its entry module resolves', () => {
    // A normal test import skips import.meta.main. Execute the real entry
    // with a stub runner and no connections so a module cycle is observable.
    const result = spawnSync(process.execPath, [
        '--preload', resolve(import.meta.dir, 'fixtures/journal-entry.ts'),
        resolve(import.meta.dir, '../heroes-quest.ts'),
    ], { encoding: 'utf8', timeout: 8000 });
    if (result.error) throw result.error;
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout.trim().split('\n').at(-1)!)).toEqual({
        requests: [7363, 7363], kit: 'entrana', gloves: 'entrana',
    });
}, 10000);
