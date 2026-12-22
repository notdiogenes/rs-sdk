import { readFileSync } from 'node:fs';

const MiB = 1024 * 1024;
// Keep small fleet hosts on the shared solver, even when several tasks see
// the same free memory sample at launch. One cold search can cost hundreds of MiB.
export const privatePlannerMinFree = 768 * MiB;
export const sharedCompatibilityMinFree = 512 * MiB;

export function plannerMemory(meminfo: string) {
    const total = /^MemTotal:\s+(\d+)\s+kB[ \t]*$/m.exec(meminfo);
    const free = /^MemAvailable:\s+(\d+)\s+kB[ \t]*$/m.exec(meminfo);
    return total && free ? { total: Number(total[1]) * 1024, available: Number(free[1]) * 1024 } : null;
}

export function hostMemory() {
    try { return plannerMemory(readFileSync('/proc/meminfo', 'utf8')); }
    catch { return null; }
}

export function plannerBlock(kind: 'private' | 'compatibility', memory = hostMemory()) {
    if (!memory) return 'Cannot verify available memory for an additional route planner.';
    if (kind === 'private' && memory.total <= 2048 * MiB) {
        return 'This host requires the shared route planner. Fleet Desk will retry when the shared planner is available.';
    }
    const floor = kind === 'private' ? privatePlannerMinFree : sharedCompatibilityMinFree;
    if (memory.available < floor) {
        return `Route planner deferred. ${Math.floor(memory.available / MiB)} MiB available, ${floor / MiB} MiB required.`;
    }
    return undefined;
}
