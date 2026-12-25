import { countItems } from '../../sdk/action-quantity';
import { auditEvent } from '../../sdk/audit-trace';
import { fishRecipes } from '../../sdk/fish-recipes';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState, NearbyLoc, NearbyNpc } from '../../sdk/types';
import { reportTaskActivity } from '../dashboard-task-activity';
import { fletchingProducts } from '../fletching-selection';
import { cookingReceipt } from './food-cooking';
import { knife, log } from './shark-tackle';
import { woodcuttingTickChop } from './woodcutting-tick-chop';

type Clock = {
    sdk: ScriptContext['sdk'];
    current(): BotWorldState & { player: NonNullable<BotWorldState['player']> };
    observe(predicate: (s: BotWorldState) => boolean, timeout: number, expected?: boolean): Promise<BotWorldState | null>;
};

const raw = (s: BotWorldState) => countItems(s.inventory, fishRecipes.shark.raw);

// Re-read each slot. The first receipt establishes that the approach to the
// range is over. Drain pending actions before retrying any remaining fish.
export async function cookSharksFast({ sdk, current, observe }: Clock, range: NearbyLoc) {
    const before = current().inventory.map(i => ({ ...i }));
    const slots = before.filter(i => i.id === fishRecipes.shark.raw);
    const started = current().tick;
    reportTaskActivity('Cooking sharks every three ticks', { quantity: slots.length + ' raw sharks' });
    let sent = 0;
    let last = started;
    for (const item of slots) {
        const state = current();
        if (!state.inventory.some(i => i.slot === item.slot && i.id === item.id)) continue;
        last = state.tick;
        const result = await sdk.sendUseItemOnLoc(item.slot, range.x, range.z, range.id);
        if (!result.success) break;
        sent++;
        if (sent === 1) {
            await observe(s => raw(s) < slots.length || s.tick >= last + 9, 5000, true);
            if (raw(current()) === slots.length) break;
        } else if (!await observe(s => s.tick >= last + 3, 5000, true)) break;
    }
    if (sent && !await observe(s => !raw(s) || s.tick >= last + 6, 5000, true))
        throw new Error('No fresh inventory after the shark cooking batch.');
    const receipt = (s: BotWorldState) => cookingReceipt(before, s.inventory, fishRecipes.shark);
    const accounted = (s: BotWorldState) => {
        const r = receipt(s);
        return r.consumed >= 0 && r.consumed <= slots.length && r.acquired >= 0 && r.burned >= 0
            && r.acquired + r.burned === r.consumed;
    };
    if (!accounted(current())) await observe(accounted, 5000, true);
    if (!accounted(current())) throw new Error('Unverified shark cooking batch.');
    const result = receipt(current());
    auditEvent('result', 'shark-range-cycle', { ...result, sent, ticks: current().tick - started, remaining: raw(current()) });
    return result.consumed;
}

const adjacent = ({ player }: BotWorldState, n: NearbyNpc) => !!player && n.distance === 1 &&
    ((n.tileX ?? n.x) === player.worldX || (n.tileZ ?? n.z) === player.worldZ);

export async function harpoonSharksFast({ sdk, current, observe }: Clock,
    spot: (s: BotWorldState) => NearbyNpc | undefined, complete: (s: BotWorldState) => boolean) {
    const start = current().tick;
    const initial = raw(current());
    let lastCatch = start, count = initial, cycles = 0, approaches = 0;
    const at = async (tick: number) => current().tick >= tick || !!await observe(s => s.tick >= tick, 5000, true);
    const find = (id: number) => current().inventory.find(i => i.id === id);
    const cast = async (npc: NearbyNpc) => {
        const op = npc.optionsWithIndex.find(o => /^harpoon$/i.test(o.text));
        return op && (await sdk.sendInteractNpc(npc.index, op.opIndex)).success;
    };
    const finish = (reason: string) => {
        const state = current();
        const full = complete(state);
        auditEvent(full ? 'milestone' : 'setback', 'shark-harpoon-cycle', {
            reason: full ? 'load complete' : reason, full, cycles, approaches, ticks: state.tick - start,
            catches: raw(state) - initial, retainedLog: !!find(log), retainedKnife: !!find(knife),
        });
        return full;
    };
    const recipe = woodcuttingTickChop(sdk, { logId: log, product: fletchingProducts.shafts.option });
    const prep = await recipe.prepare().catch(error => {
        current(); // Never turn cancellation or a changed life into a fallback.
        auditEvent('setback', 'shark-recipe-unavailable', { reason: String(error) });
        return undefined;
    });
    if (!prep) return finish('shaft recipe unavailable');
    reportTaskActivity('Harpooning sharks every three ticks', {
        decision: `${find(knife)?.name} and ${find(prep.logId)?.name} ready, arrow shaft recipe confirmed`,
    });
    while (!complete(current())) {
        const state = current();
        const tick = state.tick;
        if (raw(state) > count) {
            count = raw(state);
            lastCatch = tick;
            reportTaskActivity('Harpooning sharks every three ticks', { quantity: count + ' raw sharks' });
        }
        if (tick - lastCatch >= 190) return finish('no recent catches');
        const npc = spot(state);
        const tool = find(knife), material = find(log);
        if (!npc || !tool || !material) return finish('spot or tackle unavailable');
        if (!adjacent(state, npc)) {
            // An ordinary approach can start a six-tick cast. Cancel that cast
            // without selecting a product before attempting the first cycle.
            approaches++;
            if (!await cast(npc)) return finish('approach rejected');
            await observe(s => complete(s) || s.tick >= tick + 20 ||
                s.nearbyNpcs.some(n => n.index === npc.index && adjacent(s, n)), 12000, true);
            if (complete(current())) break;
            const k = find(knife), l = find(log);
            if (!k || !l || !(await sdk.sendUseItemOnItem(k.slot, l.slot)).success) return finish('approach interrupted');
            if (!await at(current().tick + 2) || !(await sdk.sendCloseModal()).success || !await at(current().tick + 4))
                return finish('approach timeout');
            continue;
        }

        const [used, chose, castOk, closed] = await Promise.all([
            sdk.sendUseItemOnItem(tool.slot, material.slot), sdk.sendClickComponent(prep.component),
            cast(npc), sdk.sendCloseModal(),
        ]);
        cycles++;
        if (!await at(tick + 2)) return finish('cast timeout');
        const next = current();
        const fresh = spot(next);
        if (fresh && adjacent(next, fresh)) {
            if (!await cast(fresh)) return finish('recast rejected');
        } else {
            // Cancel a queued cut if the spot moved between inputs.
            await sdk.sendWalk(next.player.worldX, next.player.worldZ);
        }
        if (!used.success || !chose.success || !castOk || !closed.success) return finish('dispatch rejected');
        if (!await at(tick + 3)) return finish('recast timeout');
    }
    return finish('load complete');
}
