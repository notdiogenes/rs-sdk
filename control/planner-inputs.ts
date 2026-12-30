import { createHash } from 'node:crypto';

// Hash the immutable collision, reach and portal inputs at the pinned task
// revision. A transport-only edit is installed independently of the index.
export async function plannerInputs(repo: string, revision: string) {
    const proc = Bun.spawn(['git', 'ls-tree', '-r', revision, '--', 'sdk/navgrid',
        'sdk/pathfinding.ts', 'sdk/pathfinding-doors.ts', 'sdk/collision-data.json',
        'server/vendor/rsmod-pathfinder', 'server/content/pack/loc.pack', 'server/content/scripts'],
        { cwd: repo, stdout: 'pipe', stderr: 'ignore' });
    const [text, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    if (code !== 0) throw Error('Cannot fingerprint planner inputs');
    const inputs = text.split('\n').filter(line => {
        const path = line.split('\t')[1];
        if (!path || path === 'sdk/navgrid/transports.json' || path === 'sdk/navgrid/planner-client.ts' ||
            path === 'sdk/navgrid/travel-executor.ts') return false;
        return !path.startsWith('server/content/scripts/') || path.endsWith('.loc');
    });
    return createHash('sha256').update(inputs.join('\n')).digest('hex');
}

export async function verifyPlannerInputs(repo: string, revision: string) {
    const proc = Bun.spawn(['git', 'show', `${revision}:sdk/native-pathfinder/data/inputs.sha256`],
        { cwd: repo, stdout: 'pipe', stderr: 'ignore' });
    const [text, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    if (code !== 0) throw Error('Cannot read the bundled planner input fingerprint');
    const expected = text.trim();
    const actual = await plannerInputs(repo, revision);
    if (expected !== actual) throw Error(`Stale native planner inputs: bundled ${expected}, actual ${actual}. Stage solver inputs, run control/rebuild-planner-data.sh, then rebuild both native releases.`);
    return actual;
}

if (import.meta.main) {
    const revision = process.argv[2] ?? 'HEAD';
    console.log(await (process.argv[3] === '--verify' ? verifyPlannerInputs : plannerInputs)(process.cwd(), revision));
}
