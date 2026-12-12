import { mock } from 'bun:test';
import * as tools from '../../../tasks/mining-pickaxes';
import { race, type MapTarget } from './pickaxe-race';
import { auditEvent } from '../../../../sdk/audit-trace';

const { SERVER, GATEWAY_URL, BOT_USERNAME } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '')) throw new Error('Isolated engine only');
const opts = JSON.parse(process.env.RS_HEROES_PICKAXE_OPTIONS!) as {
    itemId: NonNullable<tools.PickaxeOptions['itemId']>; unavailable: string[]; trailCasketId?: number;
    watchShop?: string; watchSpawn?: MapTarget;
};
if (Object.keys(opts).length) {
    if (![1265, 1267, 1269, 1271, 1273, 1275].includes(opts.itemId) ||
        !Array.isArray(opts.unavailable) || opts.unavailable.some(k => !k.startsWith('i' + opts.itemId + '-')))
        throw new Error('Invalid isolation options');
    const resolve = tools.ensureUsablePickaxe;
    mock.module('../../../tasks/mining-pickaxes', () => ({
        ...tools,
        ensureUsablePickaxe: async (...[ctx, options]: Parameters<typeof resolve>) => {
            const unavailable = new Map(options?.unavailable);
            for (const key of opts.unavailable) unavailable.set(key, 'Isolated I02 route');
            auditEvent('check', 'heroes-pickaxe-isolation', { ...opts, tick: ctx.sdk.getState()?.tick });
            const args = { ...options, itemId: opts.itemId, unavailable, trailCasketId: opts.trailCasketId };
            if (opts.watchSpawn) return race(resolve, opts.watchSpawn, ctx, args);
            if (!opts.watchShop) return resolve(ctx, args);
            // Bolkoy's upstairs trade has no supply-shop-stock audit. Observe every selected shop equally.
            let previous = '', exhausted = false, available = false;
            const stop = ctx.sdk.onStateUpdate(s => {
                if (!s.inGame || !s.player || !s.shop.isOpen) return;
                const row = s.shop.shopItems.find(i => i.id === opts.itemId);
                if (!row || previous === [row.slot, row.count, row.buyPrice].join(':')) return;
                previous = [row.slot, row.count, row.buyPrice].join(':');
                exhausted ||= row.count === 0;
                available ||= row.count > 0;
                auditEvent('check', 'heroes-pickaxe-quote', {
                    source: opts.watchShop, tick: s.tick, lifeId: s.player.lifeId, level: s.player.level,
                    itemId: row.id, slot: row.slot, stock: row.count, price: row.buyPrice,
                });
            });
            try {
                return await resolve(ctx, { ...args, checkpoint: async () => {
                    await options?.checkpoint?.();
                    // The only expected setback is the first exhausted visit. Stop on unrelated failure.
                    if (!exhausted || available) throw new Error('Isolated pickaxe shop failed outside depletion');
                } });
            } finally { stop(); }
        },
    }));
}
