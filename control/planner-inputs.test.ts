import { expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { plannerInputs, verifyPlannerInputs } from './planner-inputs';

test('publication rejects stale native inputs until the index is rebuilt; transport updates remain hot', async () => {
    const repo = mkdtempSync(join(process.cwd(), '.planner-input-test-'));
    function git(...args: string[]) {
        const result = Bun.spawnSync(['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args],
            { cwd: repo, stdout: 'pipe', stderr: 'pipe' });
        if (result.exitCode) throw Error(result.stderr.toString());
        return result.stdout.toString().trim();
    }
    function write(path: string, data: string) {
        const absolute = join(repo, path);
        mkdirSync(dirname(absolute), { recursive: true });
        writeFileSync(absolute, data);
    }
    function commit(message: string) { git('add', '.'); git('commit', '-qm', message); }
    try {
        git('init', '-q');
        write('sdk/navgrid/teleports.ts', 'export const choice = "Draynor";\n');
        write('sdk/navgrid/transports.json', '[]\n');
        commit('initial inputs');
        const original = await plannerInputs(repo, 'HEAD');
        write('sdk/native-pathfinder/data/inputs.sha256', original + '\n');
        commit('generated inputs');
        expect(await verifyPlannerInputs(repo, 'HEAD')).toBe(original);
        write('sdk/navgrid/transports.json', '[{}]\n');
        commit('transport only');
        expect(await verifyPlannerInputs(repo, 'HEAD')).toBe(original);
        write('sdk/navgrid/teleports.ts', 'export const choice = "Draynor Village";\n');
        commit('static inputs changed');
        await expect(verifyPlannerInputs(repo, 'HEAD')).rejects.toThrow('Stale native planner inputs');
        const updated = await plannerInputs(repo, 'HEAD');
        expect(updated).not.toBe(original);
        write('sdk/native-pathfinder/data/inputs.sha256', updated + '\n');
        commit('regenerated inputs');
        expect(await verifyPlannerInputs(repo, 'HEAD')).toBe(updated);
    } finally { rmSync(repo, { recursive: true, force: true }); }
});
