// Synchronize two actual clients at the landing. Return only the real post-claim scan.
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GroundItem } from '../../../../sdk/types';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_BENCH_STOP, RS_BENCH_CONTEST } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[a-f0-9]{9}$/.test(BOT_USERNAME ?? '') || RS_BENCH_STOP !== 'load' || !RS_BENCH_CONTEST) {
    throw Error('Isolated Falador bench only');
}
const base = RS_BENCH_CONTEST;
const sdk = (await import(resolve('sdk/index.ts'))).BotSDK.prototype;
const scan = sdk.scanGroundItems;
const pick = (i: GroundItem) => i.id === 1265 && i.x === 3229 && i.z === 3223;
let contested = false;
sdk.scanGroundItems = async function (radius?: number) {
    const original: GroundItem[] = await scan.call(this, radius);
    const player = this.getState().player;
    if (contested || radius !== 3 || player.level !== 2 || player.worldX !== 3229 || player.worldZ !== 3223) {
        return original;
    }
    const item = original.find(pick);
    if (!item || item.reachable === false) throw Error('No reachable pick before contention');
    contested = true;
    writeFileSync(base + '.ready', JSON.stringify({ tick: this.getState().tick, id: item.id,
        tile: [item.x, item.z, player.level] }), { flag: 'wx' });
    while (!existsSync(base + '.claimed')) await this.waitForTicks(1);
    await this.waitForTicks(1);
    const fresh: GroundItem[] = await scan.call(this, radius);
    if (fresh.some(pick)) throw Error('Rival did not remove shared pickaxe');
    writeFileSync(base + '.missing', JSON.stringify({ tick: this.getState().tick, count: 0 }), { flag: 'wx' });
    return fresh;
};
