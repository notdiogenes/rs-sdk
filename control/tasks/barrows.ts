import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import { reportTaskActivity } from '../dashboard-task-activity';
import { defineFleetTask, taskEnv } from '../fleet-task';
import { care } from './barrows/combat';
import { BROTHERS, progress, Restock, TARGET, type BarrowsContext } from './barrows/context';
import { enterTunnels, underground } from './barrows/crypts';
import { prepare, travel, escape, bankRewards } from './barrows/preparation';
import { runTunnels } from './barrows/tunnels';
import { withTaskUpdateCheckpoints, type TaskCheckpoint } from './update-checkpoint';

/** One verified deposit per Managed cycle. Interrupted trips keep the server's kill flags. */
export async function barrows({ sdk, bot }: ScriptContext, checkpoint?: TaskCheckpoint) {
    // Only isolated script-project accounts may stop underground or prepare a second load.
    const env = taskEnv();
    const stop = /^127\.0\.0\.1:\d+$/.test(env.SERVER ?? '') && /^ws:\/\/127\.0\.0\.1:\d+$/.test(env.GATEWAY_URL ?? '') &&
        /^sp[a-f0-9]{9}$/.test(env.BOT_USERNAME ?? '') ? env.RS_BENCH_STOP : undefined;
    const repeatPrepare = stop === 'prepare' && env.RS_BENCH_REPEAT_PREPARE === '1';
    await sdk.waitForReady();
    const ctx: BarrowsContext = { sdk, bot, log(event, details = {}) {
        const state = sdk.getState();
        const name = event.startsWith('barrows-') ? event : 'barrows-' + event;
        auditEvent('task-event', name, { ...details, tick: state?.tick,
            x: state?.player?.worldX, z: state?.player?.worldZ, hp: state?.player?.hp });
        if (name === 'barrows-kill') {
            const p = progress(ctx);
            reportTaskActivity('Barrows — ' + p.brothers + ' of 6 brothers — ' + p.potential + ' of ' + TARGET + ' potential');
        }
    } };
    const life = sdk.getState()?.player?.lifeId;
    const start = progress(ctx);
    ctx.log('start', { ...start, inventory: sdk.getInventory().map(i => i.id), equipment: sdk.getEquipment().map(i => i.id) });
    if (underground(ctx) && start.looted) {
        // A restarted controller cannot attribute an existing inventory to a particular chest.
        await escape(ctx);
        ctx.log('prior-collapse');
    }
    for (let trip = 1; trip <= 4; trip++) {
        throwIfExecutionAborted();
        if (!underground(ctx)) {
            reportTaskActivity('Barrows — checking equipment and supplies');
            await prepare(ctx);
            if (stop === 'prepare' && !repeatPrepare) return;
            await checkpoint?.();
            reportTaskActivity('Barrows — travelling to the mounds');
            await travel(ctx);
        }
        let loot: Map<number, number>;
        try {
            reportTaskActivity('Barrows — searching the crypts');
            await enterTunnels(ctx);
            ctx.log('tunnels', { ...progress(ctx) });
            if (stop === 'crypts') return;
            reportTaskActivity('Barrows — clearing the tunnels');
            loot = await runTunnels(ctx);
            if (!loot.size || !progress(ctx).looted) throw Error('Barrows chest rewards were not confirmed.');
            if (stop === 'tunnels') return;
        } catch (error) {
            throwIfExecutionAborted();
            const player = sdk.getState()?.player;
            if (!player || player.lifeId !== life || player.isDead || player.hp <= 0) throw error;
            const p = progress(ctx);
            ctx.log('retreat', { ...p, trip, reason: String(error) });
            await escape(ctx);
            await care(ctx).catch(e => { if (!(e instanceof Restock)) throw e; });
            if (!(error instanceof Restock) || p.looted || trip === 4) throw error;
            await checkpoint?.();
            continue;
        }
        reportTaskActivity('Barrows — returning to Varrock East Bank');
        await escape(ctx);
        const after = progress(ctx);
        if (sdk.getState()?.player?.lifeId !== life || after.looted || after.kills || after.count || after.levels)
            throw Error('Barrows did not reset after leaving with the chest rewards.');
        await bankRewards(ctx, loot);
        auditEvent('milestone', 'barrows-chest-banked', {
            brothers: BROTHERS.length, potential: TARGET, loot: Object.fromEntries(loot),
        });
        reportTaskActivity('Barrows — all six brothers defeated and chest rewards banked');
        if (repeatPrepare) await prepare(ctx);
        return;
    }
    throw Error('Barrows restock limit reached.');
}

export const runFleetTask = defineFleetTask(withTaskUpdateCheckpoints(barrows), { printState: false });
if (import.meta.main) {
    const result = await runFleetTask();
    if (!result.success) process.exitCode = 1;
}
