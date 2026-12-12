import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditEvent } from '../../../../sdk/audit-trace';
import type { ensureUsablePickaxe } from '../../../tasks/mining-pickaxes';

type Resolve = typeof ensureUsablePickaxe;
export type MapTarget = { x: number; z: number; level: number; itemId: number };

// Pause before the first real scan until a different Lite account has claimed the map item.
// Never filter or replace the SDK's results. The resolver chooses when to scan again.
export async function race(resolve: Resolve, target: MapTarget, ...[ctx, args]: Parameters<Resolve>) {
    const dir = process.env.HEROES_PICKAXE_DIR;
    if (!dir || args?.itemId !== target.itemId) throw new Error('Missing rival fixture.');
    const sdk = ctx.sdk, scan = sdk.scanGroundItems;
    const lifeId = sdk.getState()?.player?.lifeId;
    function observe() {
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.player.lifeId !== lifeId)
            throw new Error('Lost the quest player in a spawn race.');
        return s;
    }
    let scans = 0, found = false;
    sdk.scanGroundItems = async radius => {
        if (radius !== 6) return scan.call(sdk, radius);
        const p = observe().player!;
        if (p.level !== target.level || Math.max(Math.abs(p.worldX-target.x), Math.abs(p.worldZ-target.z)) > 2)
            throw new Error('Scan outside contested map tile.');
        if (!scans) {
            writeFileSync(join(dir, 'claim'), '', { flag: 'wx' });
            while (!existsSync(join(dir, 'taken'))) {
                await sdk.waitForTicks(1);
                observe();
            }
            await sdk.waitForTicks(2);
        }
        const drops = await scan.call(sdk, radius);
        const s = observe();
        const exact = drops.filter(i => i.id === target.itemId && i.x === target.x && i.z === target.z);
        found = exact.length > 0;
        auditEvent('check', 'heroes-pickaxe-scan', {
            tick: s.tick, lifeId, ...target, seen: exact.length, reachable: exact[0]?.reachable,
            position: [s.player!.worldX, s.player!.worldZ, s.player!.level],
        });
        scans++;
        return drops;
    };
    try {
        return await resolve(ctx, { ...args, checkpoint: async () => {
            await args?.checkpoint?.();
            observe();
            if (!scans || found) throw new Error('Map route failed outside the contested absence.');
            if (!existsSync(join(dir, 'miss'))) writeFileSync(join(dir, 'miss'), '', { flag: 'wx' });
        } });
    } finally { sdk.scanGroundItems = scan; }
}
