// Local I02 only. Narrow real providers and observe the live inventory before consumption.
import { BotActions } from '../../../../sdk/actions';
import { mock } from 'bun:test';
import { auditEvent } from '../../../../sdk/audit-trace';
import type { BotWorldState } from '../../../../sdk/types';
import * as coins from '../../../tasks/coin-supply';
import * as food from '../../../tasks/food';

const { SERVER, GATEWAY_URL, BOT_USERNAME, RS_HEROES_MEAL_OPTIONS } = process.env;
if (!/^127\.0\.0\.1:\d+$/.test(SERVER ?? '') || !/^ws:\/\/127\.0\.0\.1:\d+$/.test(GATEWAY_URL ?? '') ||
    !/^sp[0-9a-f]{9}$/.test(BOT_USERNAME ?? '') || !RS_HEROES_MEAL_OPTIONS) {
    throw new Error('Expected a disposable local Heroes test connection.');
}
const plan = JSON.parse(RS_HEROES_MEAL_OPTIONS) as {
    group: 'meal' | 'coins'; unavailableMeals: string[]; unavailableCoins: string[]; contestWest?: boolean;
    direct?: 'spawn' | 'drop' | 'bite'; bite?: number;
    itemId: number; interrupt: number | null; ground: [number,number] | null; npcIds: number[] | null;
};
const reason = 'Unavailable in isolated Heroes I02 fixture';
function exclude(keys: string[], original?: ReadonlyMap<string, string>) {
    const unavailable = new Map(original);
    for (const key of keys) unavailable.set(key, reason);
    return unavailable;
}
if (plan.group === 'meal') {
    if (plan.direct === 'bite') {
        const eat = BotActions.prototype.eatFood;
        BotActions.prototype.eatFood = async function (target) {
            if (!target || typeof target !== 'object' || !('id' in target) || target.id !== plan.bite)
                return eat.call(this, target);
            BotActions.prototype.eatFood = eat;
            const state = this['sdk'].getState();
            auditEvent('setback', 'heroes-bite-miss', { id: target.id, slot: target.slot, hp: state?.player?.hp,
                tick: state?.tick, lifeId: state?.player?.lifeId, dispatched: false });
            return { success: false, hpGained: 0, message: 'Suppressed first cake bite' };
        };
    }
    const resolve = food.ensureFood;
    mock.module('../../../tasks/food', () => ({
        ...food,
        ensureFood: async (...[ctx, target, options]: Parameters<typeof resolve>) => {
            let previous = '';
            const observe = (s: BotWorldState) => {
                if (!s.inGame || !s.player || s.player.isDead || s.player.hp <= 0) return;
                const inventory = s.inventory.map(({id, count}) => ({id, count}));
                const equipment = s.equipment.map(({id, count, slot}) => ({id, count, slot}));
                const key = JSON.stringify([inventory, equipment]);
                if (key === previous) return;
                previous = key;
                auditEvent('check', 'heroes-meal-inventory', {
                    tick: s.tick, lifeId: s.player.lifeId, inventory, equipment,
                });
            };
            const initial = ctx.sdk.getState();
            if (initial) observe(initial);
            const stop = ctx.sdk.onStateUpdate(observe);
            const { sdk, bot } = ctx;
            const scan = sdk.scanGroundItems, withdraw = bot.withdrawItem;
            let missed = false, interrupted = false;
            const ground = plan.ground;
            // Restrict to the exact requested tile. A contested bucket is absent on the first scan only.
            if (ground) sdk.scanGroundItems = async radius => {
                const rows = await scan.call(sdk, radius);
                const candidates = rows.filter(r => r.id === plan.itemId);
                const hits = candidates.filter(r => r.x === ground[0] && r.z === ground[1]);
                const hold = (plan.itemId === 1925 || plan.direct === 'spawn') && !missed && hits.length > 0;
                if (hold) missed = true;
                auditEvent('check', 'heroes-ground-filter', { tick: sdk.getState()?.tick, id: plan.itemId,
                    candidates: candidates.map(r => [r.x,r.z]), kept: hold ? [] : hits.map(r => [r.x,r.z]), hold });
                return rows.filter(r => r.id !== plan.itemId || !hold && hits.includes(r));
            };
            // Interrupt the first one-unit request with a real interface close. The helper must reject
            // the closed bank, replan, reopen it and make its own successful withdrawal.
            if (plan.interrupt) bot.withdrawItem = async (...args) => {
                const item = args[0];
                if (interrupted || typeof item !== 'object' || !('id' in item) || item.id !== plan.interrupt)
                    return withdraw.apply(bot, args);
                if (!sdk.isBankOpen() || args[1] !== 1 || item.count !== 1) throw new Error('Unexpected bank request');
                interrupted = true;
                const closed = await bot.closeBank();
                const rejected = await withdraw.apply(bot, args);
                auditEvent('check', 'heroes-bank-interruption', { tick:sdk.getState()?.tick, id:item.id,
                    requested:args[1], stock:item.count, closed:closed.success && !sdk.isBankOpen(),
                    carried:sdk.getInventory().filter(i=>i.id===item.id).reduce((n,i)=>n+i.count,0),
                    reason:rejected.reason, success:rejected.success });
                return rejected;
            };
            try {
                return await resolve(ctx, target, { ...options,
                    unavailable: exclude(plan.unavailableMeals, options?.unavailable) });
            } finally {
                stop();
                sdk.scanGroundItems = scan;
                bot.withdrawItem = withdraw;
            }
        },
    }));
} else if (plan.group === 'coins') {
    const resolve = coins.ensureCoins;
    mock.module('../../../tasks/coin-supply', () => ({
        ...coins,
        ensureCoins: async (...[ctx, target, bank, tile, options]: Parameters<typeof resolve>) => {
            const sdk = ctx.sdk, nearby = sdk.getNearbyNpcs, types = plan.npcIds;
            const scan = sdk.scanGroundItems;
            // The first named western visit is contested. Subsequent local scans see
            // the real map objects and must wait for their actual respawns.
            let contested = false;
            if (plan.contestWest) sdk.scanGroundItems = async radius => {
                const rows = await scan.call(sdk, radius);
                const pile = rows.find(r => r.id === 995 && r.x === 3228 && r.z === 3504);
                if (contested || !pile) return rows;
                contested = true;
                auditEvent('check', 'heroes-coin-contested', { tick: sdk.getState()?.tick,
                    x: pile.x, z: pile.z, count: pile.count });
                return rows.filter(r => r !== pile);
            };
            let hiddenAt: number | undefined, released = false;
            if (types) sdk.getNearbyNpcs = () => {
                const rows = nearby.call(sdk), tick = sdk.getState()?.tick;
                const matches = rows.filter(r => types.includes(r.id) && r.hp !== 0 && !r.inCombat &&
                    r.reachable !== false && r.optionsWithIndex.some(o => /^pickpocket$/i.test(o.text)));
                if (!matches.length || tick === undefined || released) return rows;
                hiddenAt ??= tick;
                released = tick > hiddenAt;
                auditEvent('check', 'heroes-npc-filter', { tick, released, types:matches.map(r => r.id),
                    ...(options?.localRogue && { targets:matches.map(r => ({ id:r.id,index:r.index,
                        x:r.tileX ?? r.x,z:r.tileZ ?? r.z })) }) });
                return released ? rows : rows.filter(r => !types.includes(r.id));
            };
            const observe = (phase: 'entry' | 'exit') => {
                if (!options?.localRogue) return;
                const s = sdk.getState(), p = s?.player;
                if (!s?.inGame || !p || p.isDead || p.hp <= 0) throw new Error('Missing local coin observation');
                const skill = s.skills.find(k => k.name === 'Thieving');
                auditEvent('check', 'heroes-rogue-inventory', { phase, tick:s.tick, target, lifeId:p.lifeId,
                    x:p.worldX,z:p.worldZ,level:p.level,hp:p.hp,combat:p.combat?.inCombat,
                    thieving:skill?.level,xp:skill?.experience,
                    inventory:s.inventory.map(({id,count}) => ({id,count})) });
            };
            try {
                observe('entry');
                const result = await resolve(ctx, target, bank, tile, { ...options,
                    unavailable: exclude(plan.unavailableCoins, options?.unavailable) });
                observe('exit');
                return result;
            } finally { sdk.getNearbyNpcs = nearby; sdk.scanGroundItems = scan; }
        },
    }));
} else {
    throw new Error('Unknown Heroes I02 fixture group.');
}
